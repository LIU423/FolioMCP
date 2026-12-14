#let sans = ("Arial", "Aptos", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Source Han Sans SC")
#let serif = ("Times New Roman", "Libertinus Serif", "SimSun", "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "Microsoft YaHei", "PingFang SC")

#let contact(value, active) = {
  let label = text(value)
  if not active { return label }
  if value.contains("@") { return link("mailto:" + value, label) }
  if value.match(regex("^[+0-9 ()-]+$")) != none {
    return link("tel:" + value.replace(regex("[ ()-]"), ""), label)
  }
  label
}

// Job citations stay visible in print; only the approved short label links out.
#let job-citation(ref, accent, body-pt) = {
  block(breakable: false, sticky: true, above: 0.62em, below: 0.64em, {
    set text(size: calc.max(body-pt * 0.93, 9.5) * 1pt, fill: rgb("#364747"))
    set par(leading: 0.54em)
    text(style: "italic", ref.title) + h(0.45em) + link(ref.url, text(fill: accent, ref.label))
  })
}

#let inline(value) = {
  let pieces = value.split("**")
  let matched = if calc.odd(pieces.len()) { pieces.len() } else { pieces.len() - 1 }
  pieces.enumerate().map(((index, part)) => {
    if index >= matched { text("**" + part) }
    else if calc.odd(index) {
      if part == "" { text("****") } else { strong(text(part)) }
    } else { text(part) }
  }).join()
}

#let authors(names, own) = names.map(name => {
  if own.contains(name.trim().trim("*").trim()) { strong(text(name)) } else { text(name) }
}).join(", ")
