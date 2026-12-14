#let mark-doc-end() = context {
  let pos = here().position()
  let marks = if sys.inputs.at("outline", default: "") != "yes" { () } else { query(<folio-bullet>).map(mark => {
    let p = mark.location().position()
    (..mark.value, page: p.page, y: p.y.pt())
  }) }
  let outline = sys.inputs.at("outline", default: "") == "yes"
  let headings = if not outline { () } else { query(<folio-section>).map(mark => {
    let p = mark.location().position()
    (..mark.value, page: p.page, y: p.y.pt())
  }) }
  let pairs = if not outline { () } else { query(<folio-pair>).map(mark => mark.value) }
  let rows = if not outline { () } else { query(<folio-row>).map(mark => mark.value) }
  [#metadata((rows: rows, page: pos.page, y: pos.y.pt(), marks: marks, headings: headings, pairs: pairs)) <folio-doc-end>]
}
