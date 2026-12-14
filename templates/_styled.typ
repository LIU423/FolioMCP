#import "_i18n.typ": inline, authors
#import "_roles.typ": settings, part, scale, masthead, band, entry-label, citation
#import "_telemetry.typ": mark-doc-end
#import "_anchors.typ": selectable, heading
#import "_sections.typ": rows

// Styles change presentation only. Keep publication metadata, authors and
// dates selectable, with no icons or text converted to images in the PDF.
#let styled(data, academic: false) = {
  let (profile, content, layout, design) = data
  let ruled = design.style == "journal-ruled"
  let journal = design.style != "modern"
  let zh = content.lang == "zh"
  let ink = rgb(design.color)
  let quiet = rgb("#3d4749")
  let name = profile.name.at(content.lang, default: profile.name.values().first())
  let room = 210mm - 2 * layout.margin_mm * 1mm
  set page("a4", margin: layout.margin_mm * 1mm,
    header: if academic { context if counter(page).get().first() > 1 { text(size: 8.5pt, fill: quiet, name) } },
    numbering: if academic { "1" })
  // Every text box starts at this edge; dates derive their own edge from it
  // so title and date baselines stay level at different sizes.
  let edge = 0.72
  set text(font: design.body, size: layout.font_size_pt * 1pt, fill: rgb("#202524"),
    top-edge: edge * 1em, tracking: design.body_tracking / 100 * 1em, lang: content.lang, cjk-latin-spacing: auto)
  // Typst list spacing replaces paragraph leading. Add the requested extra
  // space to the normal line gap so consecutive bullets never run together.
  // Rhythm, tight to loose: title to its body, bullet to bullet, entry to
  // entry, section to section.
  let leading = layout.line_leading_em * 1em
  set par(leading: leading)
  set block(spacing: leading + 1pt)
  set list(spacing: leading + design.bullet_gap_pt * 1pt, indent: 0em, body-indent: 0.7em)
  let rule(width) = block(width: 100%, height: width, fill: ink)
  // Right column fits the date itself, capped so a long location wraps
  // instead of starving the title.
  let head(node, label, date, role, item) = {
    if date == none { return label }
    let adjusted = role in settings or "date" in settings or "subtitle" in item
    let title-size = calc.max(..scale(role), ..scale("date"),
      if "subtitle" in item { calc.max(..scale("subtitle")) } else { 0pt })
    let stamp = part("date", node, text(fill: quiet, date))
    let stamp = text(top-edge: edge * title-size, stamp)
    if adjusted { label = text(top-edge: edge * title-size, label) }
    context {
      let width = calc.min(measure(stamp).width + 0.5pt, room * 0.4)
      grid(columns: (1fr, width), column-gutter: 1em, label, align(right, stamp))
    }
  }

  if journal and not ruled { rule(2pt); v(0.95em, weak: true) }
  masthead(value => text(
    weight: if journal { "regular" } else { "bold" }, tracking: design.name_tracking / 100 * 1em,
    fill: if journal and not ruled { ink } else { rgb("#202524") }, value),
    if journal and not ruled { 0.8em } else { 0.72em }, quiet, empty: not ruled, name-font: design.heading)
  if not ruled {
    v(if journal { 0.9em } else { 1em }, weak: true)
    rule(if journal { 0.65pt } else { 1.7pt })
  }

  for section in content.sections {
    // Air above a label separates sections; the label then hugs its first
    // entry, closer than entries sit to each other.
    let before = layout.section_gap_pt * 1pt + 0.5em
    let after = leading + if journal { 1.5pt } else { 1pt }
    v(before, weak: true)
    let label = band(heading(section.id, text(font: design.heading, weight: if journal { "regular" } else { "bold" },
      style: if journal and not zh { "italic" } else { "normal" },
      tracking: design.section_tracking / 100 * 1em, fill: ink, part("section", section.id, inline(section.title)))))
    if ruled {
      block(sticky: true, below: leading + 0.5pt)[
        #set block(spacing: 0pt)
        #label
        #v(0.4em)
        #rule(0.55pt)
      ]
    } else {
      block(sticky: true, below: after, label)
    }
    rows(section, layout, design.item_gap_pt * 1pt + leading, (index, item, lane: 0) => {
      let publication = item.at("publication", default: none)
      let node = section.id + "/" + item.id
      let date = if lane == 0 { item.at("date", default: none) } else { none }
      if academic and publication != none {
        let title = entry-label(node, item, publication: true, number: index + 1)
        let own = profile.name.values()
        let highlighted = publication.at("highlight_author", default: none)
        if highlighted != none { own.push(highlighted.trim().trim("*").trim()) }
        let venue = publication.at("venue", default: none)
        let status = publication.status.replace("_", " ")
        block(sticky: true, below: leading, head(node, title, date, "citation_title", item))
        block(above: leading, sticky: item.bullets.len() > 0, part("citation_label", node, [#authors(publication.authors, own) #if venue != none [ · #emph(text(venue))] · #text(fill: ink, status)]))
      } else {
        block(sticky: item.bullets.len() > 0, below: leading, head(node, entry-label(node, item), date, "title", item))
      }
      if lane != 0 and "date" in item {
        block(above: 0.36em, below: leading, part("date", node, text(fill: quiet, item.date)))
      }
      if not academic and "citation" in item { citation(node, item.citation, ink) }
      if item.bullets.len() > 0 {
        set block(above: leading)
        list(tight: false, ..item.bullets.map(bullet => selectable(node + "/" + bullet.id,
          part("bullet", node + "/" + bullet.id, inline(bullet.text)), lane: lane)))
      }
    })
  }
  mark-doc-end()
}
