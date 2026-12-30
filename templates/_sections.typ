#import "_anchors.typ": selectable
#import "_i18n.typ": inline
#import "_roles.typ": part, entry-label

// Pair adjacent short entries only. Never split a pair, resize text or
// reorder a later entry to fill a hole. Use the same card for a lone tail.
#let rows(section, layout, gap, ordinary, room: none) = {
  let choices = layout.at("section_columns", default: (:))
  if choices.at(section.id, default: 1) != 2 {
    for (index, item) in section.items.enumerate() {
      if index > 0 { v(gap, weak: true) }
      ordinary(index, item)
    }
    return
  }
  let compact = not layout.at("single_column", default: false)
  // Compact preserves old reference cards. Explicit body pairs use the full
  // template (bullets, citation link, publication and date), measured at half width.
  let expanded = layout.at("section_pairing", default: (:)).at(section.id, default: "compact") == "expanded"
  let gutter = 8mm
  let width = ((if room == none { 210mm - 2 * layout.margin_mm * 1mm } else { room }) - gutter) / 2
  let path(item) = section.id + "/" + item.id
  let note(items, reason, field: none) = {
    if sys.inputs.at("outline", default: "") == "yes" {
      [#metadata((section: section.id, items: items.map(path), reason: reason, field: field)) <folio-row>]
    }
  }
  let entry(item, lane) = {
    let key = path(item)
    let date = item.at("date", default: none)
    let lines = (entry-label(key, item, compact: true),)
    if date != none { lines.push(part("date", key, text(fill: rgb("#384b47"), date), compact: true)) }
    for bullet in item.bullets {
      let ref = key + "/" + bullet.id
      lines.push(selectable(ref, part("bullet", ref, inline(bullet.text), compact: true), lane: lane))
    }
    block(breakable: false)[
      #set text(size: 1.04em)
      #set par(justify: false)
      #if lane == 1 and sys.inputs.at("outline", default: "") == "yes" [#metadata(section.id) <folio-pair>]#lines.join(linebreak())
    ]
  }
  let card(i, item, lane) = {
    if not expanded { return entry(item, lane) }
    block(breakable: false, width: width, {
      set par(justify: false)
      if lane == 1 and sys.inputs.at("outline", default: "") == "yes" [#metadata(section.id) <folio-pair>]
      ordinary(i, item, lane: lane)
    })
  }
  context {
    let problem(i, item) = {
      if not expanded and "publication" in item { return ("publication", none) }
      if not expanded and "citation" in item { return ("citation", none) }
      if not expanded and item.bullets.len() > 3 { return ("too_many_bullets", none) }
      // CJK text can wrap without spaces. Test runs of potentially unbreakable
      // characters at their assigned type size before measuring the whole card.
      let fields = (("title", item.title), ("subtitle", item.at("subtitle", default: "")),
        ("date", item.at("date", default: ""))) + item.bullets.map(b => ("bullet", b.text))
      if "citation" in item {
        fields += (("citation_title", item.citation.title), ("citation_label", item.citation.label))
      }
      if "publication" in item {
        fields += (("citation_label", item.publication.authors.join(" ") + " " + item.publication.at("venue", default: "")),)
      }
      for (role, value) in fields {
        for word in value.split(regex("[\s\p{Han}\p{Hiragana}\p{Katakana}\p{Hangul}]+")) {
          if word.len() > 0 and measure(part(role, "", text(weight: "bold", word), compact: not expanded)).width > width - (if expanded { text.size } else { 0pt }) {
            return ("unbreakable", role)
          }
        }
      }
      let limit = if expanded { (297mm - 2 * layout.margin_mm * 1mm) * 0.48 } else { 5.65 * text.size }
      if measure(card(i, item, 0), width: width).height > limit { return ("too_tall", none) }
      none
    }
    let reasons = section.items.enumerate().map(((i, item)) => problem(i, item))
    let i = 0
    while i < section.items.len() {
      if i > 0 { v(gap, weak: true) }
      let a = section.items.at(i)
      let b = section.items.at(i + 1, default: none)
      let issue = reasons.at(i)
      if issue != none {
        note((a,), if compact { issue.first() } else { "global_single" }, field: issue.last())
        ordinary(i, a)
        i += 1
      } else if compact and b != none and reasons.at(i + 1) == none {
        note((a, b), "paired")
        block(breakable: false, grid(columns: (1fr, 1fr), column-gutter: gutter, card(i, a, 1), card(i + 1, b, 2)))
        i += 2
      } else {
        note((a,), if not compact { "global_single" } else if b == none { "alone" } else { "neighbor_incompatible" })
        if expanded { ordinary(i, a) } else { entry(a, 0) }
        i += 1
      }
    }
  }
}
