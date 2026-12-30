#import "_i18n.typ": inline

// Never parse user text as markup. The ephemeral SVG annotation index is
// deliberately absent from PDF jobs and frozen archives.
#let data = json(sys.inputs.data)
#let index = if sys.inputs.at("regions", default: "") == "yes" { json("regions.json") } else { (:) }
#let settings = data.layout.at("typography", default: (:))
#let cjk = regex("[\p{Han}\p{Hiragana}\p{Katakana}\p{Hangul}\u{3001}-\u{303f}\u{ff01}-\u{ff60}]+")

#let scale(role, compact: false) = {
  let fallback = if compact {
    data.layout.font_size_pt * 1.04 * if role == "title" { 1.05 } else { 1 }
  } else { data.roles.at(role).size_pt }
  let change = settings.at(role, default: (:))
  let base = change.at("size_pt", default: fallback)
  (change.at("latin_size_pt", default: base) * 1pt, change.at("cjk_size_pt", default: base) * 1pt)
}

#let weight-num(value, fallback) = {
  if value == "regular" { 400 } else if value == "medium" { 500 } else if value == "semibold" { 600 } else if value == "bold" { 700 } else { fallback }
}

#let part(role, node, body, url: none, compact: false, side: none) = {
  let ordinal = index.at(role + ":" + node, default: none)
  let change = settings.at(role, default: (:))
  let (latin, east) = scale(role, compact: compact)
  let factor = if side != none { side.at("scale", default: 1.0) } else { 1.0 }
  let latin = calc.max(7pt, latin * factor)
  let east = calc.max(7pt, east * factor)
  let target = if ordinal == none { url } else {
    "https://folio.invalid/hit/" + str(ordinal) + if compact { "-compact" } else { "" }
  }
  let region = data.roles.at(role).at("regional", default: none)
  let side-font = if side != none { side.at("font", default: none) } else { none }
  let side-body-weight = if side != none and role not in ("section", "title", "citation_title", "name") {
    weight-num(side.at("body_weight", default: none), none)
  } else { none }
  let role-fonts = data.roles.at(role).fonts
  let use-fonts = if side-font != none { (side-font,) + role-fonts.filter(f => f != side-font) } else { role-fonts }
  set text(font: use-fonts) if side-font != none or region != none or "latin" in change or "cjk" in change
  set text(size: latin)
  set text(weight: side-body-weight) if side-body-weight != none
  let linked = if target == none { body } else { link(target, body) }
  if region != none {
    // Kana provides a Japanese signal. Shared Han-only runs need an explicit
    // document preference, not a guess based on the Studio UI language.
    show cjk: it => {
      let kana = it.text.match(regex("[\p{Hiragana}\p{Katakana}]")) != none
      text(font: if kana { region.kana } else { region.east }, size: east, it)
    }
    linked
  } else if east == latin { linked } else {
    show cjk: it => text(size: east, it)
    linked
  }
}

// An optional subtitle is never inferred by punctuation. Strong applies
// only to the main title and does not style the subtitle or separator.
#let role-weight(role, fallback) = {
  let weight = settings.at(role, default: (:)).at("weight", default: none)
  weight-num(weight, fallback)
}

#let subtitle-label(node, item, side: none) = part("subtitle", node, text(fill: rgb("#3d4749"), inline(item.subtitle)), side: side)

#let entry-label(node, item, compact: false, publication: false, number: none, subtitle: true, side: none) = {
  let url = if publication { item.publication.at("url", default: none) } else { item.at("url", default: none) }
  let role = if publication { "citation_title" } else { "title" }
  let label = inline(item.title)
  if number != none { label = [#number. #label] }
  let fallback-weight = role-weight(role, "bold")
  let w = if side != none { weight-num(side.at("title_weight", default: none), fallback-weight) } else { fallback-weight }
  part(role, node, text(weight: w, label), url: url, compact: compact, side: side)
  if subtitle and "subtitle" in item {
    part("subtitle", node, [ · #inline(item.subtitle)], compact: compact, side: side)
  }
}

#let citation(node, ref, accent, side: none) = {
  block(breakable: false, sticky: true, above: 0.62em, below: 0.64em, {
    set text(size: data.roles.citation_title.size_pt * 1pt, fill: rgb("#364747"))
    set par(leading: 0.54em)
    part("citation_title", node, text(style: "italic", ref.title), side: side) + h(0.45em) + part("citation_label", node, text(fill: accent, ref.label), url: ref.url, side: side)
  })
}

#let band(label) = {
  let color = data.layout.at("section_band", default: "none")
  if color == "none" { return label }
  block(width: 100%, fill: rgb(color), inset: (x: 4pt, y: 3pt), label)
}

#let masthead(name, gap, quiet, empty: true, name-font: none) = {
  let profile = data.profile
  let split = data.layout.at("header_layout", default: "stacked") == "split"
  let selected = "resume" in data.content
  let values = ()
  for key in ("email", "phone", "location") {
    if key in profile {
      let value = profile.at(key)
      let uri = if selected and key == "email" { "mailto:" + value }
      else if selected and key == "phone" and value.match(regex("^[+0-9 ()-]+$")) != none {
        "tel:" + value.replace(regex("[ ()-]"), "")
      }
      values.push(("contact", key, value, uri))
    }
  }
  for (i, home) in profile.at("links", default: ()).enumerate() {
    values.push(("homepage", str(i), home.label, home.url))
  }
  let token(field, string) = part(field.at(0), field.at(1), text(fill: quiet, string), url: field.at(3))
  let width = 210mm - 2 * data.layout.margin_mm * 1mm
  let draw(raw) = {
    set text(font: name-font) if name-font != none
    part("name", "", name(raw))
  }
  let identity = draw(profile.name.at(data.content.lang, default: profile.name.values().first()))
  if split and values.len() > 0 {
    context {
      let gutter = 10pt
      let left-width = calc.min(calc.max(measure(identity).width + 1pt, width * 0.32), width * 0.49)
      let right-width = width - left-width - gutter
      // Wrap a long unbroken address without inserting visible hyphens or
      // changing the destination. Ordinary labels use a single run.
      let fitted(field) = {
        let raw = field.at(2)
        if measure(token(field, raw)).width <= right-width { return token(field, raw) }
        let lines = ()
        let remainder = raw
        while remainder.len() > 0 {
          let chars = remainder.clusters()
          let low = 1
          let high = chars.len()
          while low < high {
            let mid = calc.ceil((low + high) / 2)
            if measure(token(field, chars.slice(0, mid).join())).width <= right-width - 0.5pt {
              low = mid
            } else { high = mid - 1 }
          }
          lines.push(token(field, chars.slice(0, low).join()))
          remainder = if low == chars.len() { "" } else { chars.slice(low).join() }
        }
        lines.join(linebreak())
      }
      let body = values.map(fitted).join(linebreak())
      let too-wide = data.profile.name.at(data.content.lang, default: profile.name.values().first()).split(regex("\s+")).any(word =>
        measure(draw(word)).width > left-width)
      if too-wide or measure(identity, width: left-width).height > 2.8 * data.roles.name.size_pt * 1pt {
        block(below: 0pt, identity)
        v(gap)
        block(above: 0pt, body)
      } else {
        grid(columns: (left-width, right-width), column-gutter: gutter, align(left + horizon, identity), align(right + horizon, body))
      }
    }
    return
  }
  block(below: 0pt, identity)
  if split { return }
  v(gap)
  if values.len() > 0 or empty {
    block(above: 0pt, text(size: data.roles.contact.size_pt * 1pt, fill: quiet,
      values.map(field => token(field, field.at(2))).join(h(0.25em) + [·] + h(0.25em))))
  }
}
