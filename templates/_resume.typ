#import "_i18n.typ": sans, serif, inline, authors
#import "_roles.typ": settings, part, scale, masthead, band, entry-label, citation
#import "_telemetry.typ": mark-doc-end
#import "_anchors.typ": selectable, heading
#import "_sections.typ": rows
#import "_styled.typ": styled

#let resume(data, academic: false) = {
  if "design" in data { return styled(data, academic: academic) }
  let (profile, content, layout) = data
  let name = profile.name.at(content.lang, default: profile.name.values().first())
  let quiet = luma(70)
  let room = 210mm - 2 * layout.margin_mm * 1mm
  set page("a4", margin: layout.margin_mm * 1mm,
    header: if academic { context if counter(page).get().first() > 1 { text(size: 8.5pt, fill: quiet, name) } },
    numbering: if academic { "1" })
  set text(font: if academic { serif } else { sans }, size: layout.font_size_pt * 1pt,
    lang: content.lang, cjk-latin-spacing: auto)
  // Rhythm, tight to loose: title to its body, bullet to bullet, entry to
  // entry, section to section.
  let leading = layout.line_leading_em * 1em
  set par(leading: leading, justify: academic)
  set block(spacing: leading + 1pt)
  set list(spacing: leading + 1pt, indent: 0.2em, body-indent: 0.5em)
  // Preserve legacy font metrics unless the user requests independent
  // sizes. Then anchor the two columns to the same first baseline.
  let head(node, label, date, role, item) = {
    if date == none { return label }
    let adjusted = role in settings or "date" in settings or "subtitle" in item
    let title-size = calc.max(..scale(role), ..scale("date"),
      if "subtitle" in item { calc.max(..scale("subtitle")) } else { 0pt })
    let stamp = part("date", node, text(fill: quiet, date))
    if adjusted {
      let common = title-size * 0.72
      label = text(top-edge: common, label)
      stamp = text(top-edge: common, stamp)
    }
    context {
      let width = calc.min(measure(stamp).width + 0.5pt, room * 0.4)
      grid(columns: (1fr, width), column-gutter: 1em, label, align(right, stamp))
    }
  }

  masthead(value => text(weight: "bold", value), 0.75em, quiet)

  for section in content.sections {
    v(layout.section_gap_pt * 1pt + 0.4em, weak: true)
    block(sticky: true, below: leading + 1.5pt, band(heading(section.id, text(weight: "bold", part("section", section.id, inline(section.title))))))
    rows(section, layout, leading + if academic { 7pt } else { 4.5pt }, (index, item, lane: 0) => {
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
        block(above: leading, part("citation_label", node, [#authors(publication.authors, own) #if venue != none [ · #emph(text(venue))] · #box(fill: luma(235), inset: (x: 3pt, y: 2pt), radius: 2pt, text(size: 0.86em, status))]))
      } else {
        block(sticky: item.bullets.len() > 0, below: leading, head(node, entry-label(node, item), date, "title", item))
      }
      if lane != 0 and "date" in item {
        block(above: 0.36em, below: leading, part("date", node, text(fill: quiet, item.date)))
      }
      if not academic and "citation" in item { citation(node, item.citation, rgb("#23516e")) }
      if item.bullets.len() > 0 {
        set block(above: leading)
        list(..item.bullets.map(bullet => selectable(node + "/" + bullet.id,
          part("bullet", node + "/" + bullet.id, inline(bullet.text)), lane: lane)))
      }
    })
  }
  mark-doc-end()
}
