#import "_i18n.typ": inline, authors
#import "_roles.typ": settings, part, scale, masthead, band, entry-label, citation, role-weight, weight-num, subtitle-label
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
  let heading-mode = if academic { "above" } else { layout.at("section_heading", default: "above") }
  let swiss = heading-mode == "margin"
  let sidebar-requested = heading-mode == "sidebar" and not layout.at("single_column", default: false)
  let rail = layout.at("margin_rail_mm", default: 28) * 1mm
  let rail-gap = if rail <= 22mm { 3.5mm } else { 4mm }
  let side-w = layout.at("sidebar_width_mm", default: 54) * 1mm
  let side-pad = 3.5mm
  let side-raw = layout.at("sidebar_style", default: (:))
  let side-bg = side-raw.at("background", default: "none")
  let side-has-bg = side-bg != "none"
  let side-scale = if "font_size_pt" in side-raw { side-raw.font_size_pt / layout.font_size_pt } else { 1.0 }
  let side-spec = (
    font: side-raw.at("font", default: none),
    scale: side-scale,
    title_weight: side-raw.at("title_weight", default: none),
    body_weight: side-raw.at("body_weight", default: none),
  )
  let main-w = if side-has-bg { room - side-w - 11.5mm } else { room - side-w - 2 * side-pad }
  let measure-width = if swiss { room - rail - rail-gap } else { room }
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
  let head(node, label, date, role, item, col-width: measure-width) = {
    if date == none { return label }
    let adjusted = role in settings or "date" in settings or "subtitle" in item
    let title-size = calc.max(..scale(role), ..scale("date"),
      if "subtitle" in item { calc.max(..scale("subtitle")) } else { 0pt })
    let stamp = part("date", node, text(fill: quiet, date))
    let stamp = text(top-edge: edge * title-size, stamp)
    if adjusted { label = text(top-edge: edge * title-size, label) }
    context {
      let width = calc.min(measure(stamp).width + 0.5pt, col-width * 0.4)
      grid(columns: (1fr, width), column-gutter: 1em, label, align(right, stamp))
    }
  }

  if journal and not ruled { rule(2pt); v(0.95em, weak: true) }
  masthead(value => text(
    weight: role-weight("name", if journal { "regular" } else { "bold" }), tracking: design.name_tracking / 100 * 1em,
    fill: if journal and not ruled { ink } else { rgb("#202524") }, value),
    if journal and not ruled { 0.8em } else { 0.72em }, quiet, empty: not ruled, name-font: design.heading)
  if not ruled {
    v(if journal { 0.9em } else { 1em }, weak: true)
    rule(if journal { 0.65pt } else { 1.7pt })
  }

  let render-section(section, index, col-width, layout-mode: "above") = {
    let is-margin = layout-mode == "margin"
    let is-side-left = layout-mode == "sidebar-left"
    let is-side-right = layout-mode == "sidebar-right"
    let is-swiss-entry = is-margin or is-side-right
    let side-arg = if is-side-left { side-spec } else { none }
    let local-leading = if is-side-left and "line_leading_em" in side-raw {
      side-raw.line_leading_em * 1em
    } else if is-side-left {
      leading * 0.92
    } else { leading }
    // Air above a label separates sections; the label then hugs its first
    // entry, closer than entries sit to each other.
    let before = if is-side-left {
      layout.section_gap_pt * 0.9pt + 0.35em
    } else if is-side-right {
      layout.section_gap_pt * 1pt + 0.4em
    } else {
      layout.section_gap_pt * 1pt + 0.5em
    }
    let after = if is-side-left {
      local-leading + 3pt
    } else {
      leading + if journal { 1.5pt } else { 1pt }
    }
    if not (is-side-left or is-side-right) or index > 0 {
      v(before, weak: true)
    }
    if (is-margin or is-side-left or is-side-right) and index > 0 {
      block(width: 100%, height: 0.5pt, fill: if is-side-left and side-has-bg { ink.transparentize(78%) } else { rgb("#c6d0dc") }, sticky: true)
      v(if is-side-left { 0.65em } else { 0.8em }, weak: true)
    }
    let label = band(heading(section.id, text(font: design.heading, weight: role-weight("section", if journal { "regular" } else { "bold" }),
      style: if journal and not zh { "italic" } else { "normal" },
      tracking: design.section_tracking / 100 * 1em, fill: ink, part("section", section.id, inline(section.title), side: side-arg))))
    if not is-margin and ruled {
      block(sticky: true, below: leading + 0.5pt)[
        #set block(spacing: 0pt)
        #label
        #v(0.4em)
        #rule(0.55pt)
      ]
    } else if not is-margin {
      block(sticky: true, below: after, label)
    }
    let side-item-base = if "item_gap_pt" in side-raw { side-raw.item_gap_pt * 1pt } else { design.item_gap_pt * 0.8pt }
    let side-bullet-base = if "bullet_gap_pt" in side-raw { side-raw.bullet_gap_pt * 1pt } else { design.bullet_gap_pt * 0.7pt }
    let item-gap = if is-side-left { side-item-base + local-leading } else { design.item_gap_pt * 1pt + leading }
    let entries = rows(section, layout, item-gap, (idx, item, lane: 0) => {
      let publication = item.at("publication", default: none)
      let node = section.id + "/" + item.id
      let date = if lane == 0 { item.at("date", default: none) } else { none }
      if academic and publication != none {
        let title = entry-label(node, item, publication: true, number: idx + 1)
        let own = profile.name.values()
        let highlighted = publication.at("highlight_author", default: none)
        if highlighted != none { own.push(highlighted.trim().trim("*").trim()) }
        let venue = publication.at("venue", default: none)
        let status = publication.status.replace("_", " ")
        block(sticky: true, below: leading, head(node, title, date, "citation_title", item, col-width: col-width))
        block(above: leading, sticky: item.bullets.len() > 0, part("citation_label", node, [#authors(publication.authors, own) #if venue != none [ · #emph(text(venue))] · #text(fill: ink, status)]))
      } else if is-side-left {
        let title = entry-label(node, item, subtitle: false, side: side-spec)
        let has-sub = "subtitle" in item
        let has-date = date != none
        let has-more = has-sub or has-date or item.bullets.len() > 0 or "citation" in item
        block(sticky: has-more, below: if has-more { 0.28em } else { 0pt }, title)
        if has-sub {
          let sub-more = has-date or item.bullets.len() > 0 or "citation" in item
          block(sticky: sub-more, above: 0pt, below: if sub-more { 0.25em } else { 0pt }, subtitle-label(node, item, side: side-spec))
        }
        if has-date {
          block(sticky: item.bullets.len() > 0 or "citation" in item, above: 0pt, below: if item.bullets.len() > 0 or "citation" in item { 0.35em } else { 0pt }, part("date", node, text(fill: quiet, date), side: side-spec))
        }
      } else {
        if is-swiss-entry and "subtitle" in item and lane == 0 {
          let title = entry-label(node, item, subtitle: false)
          let company = subtitle-label(node, item)
          block(sticky: true, below: 0.4em, {
            std.layout(size => {
              let stamp = if date == none { none } else { part("date", node, text(fill: quiet, date)) }
              let fits(label) = stamp == none or measure(label).width + measure(stamp).width + text.size + 0.5pt <= size.width
              if fits(title) {
                block(head(node, title, date, "title", item, col-width: col-width), below: 0.36em)
                company
              } else {
                block(title, below: 0.36em)
                if fits(company) { head(node, company, date, "subtitle", item, col-width: col-width) }
                else { company; linebreak(); stamp }
              }
            })
          })
        } else {
          block(sticky: item.bullets.len() > 0, below: leading, head(node, entry-label(node, item), date, "title", item, col-width: col-width))
        }
      }
      if not is-side-left and lane != 0 and "date" in item {
        block(above: 0.36em, below: leading, part("date", node, text(fill: quiet, item.date)))
      }
      if not academic and "citation" in item { citation(node, item.citation, ink, side: side-arg) }
      if item.bullets.len() > 0 {
        set block(above: if is-side-left { local-leading * 0.9 } else { leading })
        set list(spacing: local-leading + side-bullet-base, body-indent: 0.52em) if is-side-left
        list(tight: false, ..item.bullets.map(bullet => selectable(node + "/" + bullet.id,
          part("bullet", node + "/" + bullet.id, inline(bullet.text), side: side-arg), lane: lane)))
      }
    }, room: col-width)
    if is-margin {
      grid(columns: (rail, 1fr), column-gutter: rail-gap,
        grid.cell(breakable: true, label), grid.cell(breakable: true, entries))
    } else { entries }
  }

  let sidebar-ids = layout.at("sidebar_sections", default: none)
  let in-sidebar(section) = if sidebar-ids != none {
    section.id in sidebar-ids
  } else {
    section.at("kind", default: "") in ("skills", "languages", "education")
  }
  let left-sections = if sidebar-requested { content.sections.filter(in-sidebar) } else { () }
  let right-sections = if sidebar-requested { content.sections.filter(s => not in-sidebar(s)) } else { () }
  let use-sidebar = sidebar-requested and left-sections.len() > 0 and right-sections.len() > 0

  if use-sidebar {
    v(layout.section_gap_pt * 0.85pt + 0.45em, weak: true)
    let left-leading = if "line_leading_em" in side-raw { side-raw.line_leading_em * 1em } else { leading * 0.92 }
    grid(
      columns: if side-has-bg { (side-w + 7mm, 1fr) } else { (side-w + side-pad, 1fr) },
      column-gutter: if side-has-bg { 4.5mm } else { side-pad },
      inset: (x, y) => if side-has-bg {
        if x == 0 { (left: 3.5mm, right: 3.5mm, top: 3mm, bottom: 3.5mm) } else { (top: 3mm) }
      } else {
        if x == 0 { (right: side-pad) } else { (:) }
      },
      fill: (x, y) => if side-has-bg and x == 0 { rgb(side-bg) } else { none },
      stroke: (x, y) => if not side-has-bg and x == 0 { (right: 0.5pt + rgb("#c6d0dc")) } else { none },
      grid.cell(breakable: true, {
        set par(leading: left-leading)
        set block(spacing: left-leading + 1pt)
        for (index, section) in left-sections.enumerate() {
          render-section(section, index, side-w, layout-mode: "sidebar-left")
        }
      }),
      grid.cell(breakable: true, {
        for (index, section) in right-sections.enumerate() {
          render-section(section, index, main-w, layout-mode: "sidebar-right")
        }
      }),
    )
  } else {
    for (index, section) in content.sections.enumerate() {
      render-section(section, index, measure-width, layout-mode: if swiss { "margin" } else { "above" })
    }
  }
  mark-doc-end()
}
