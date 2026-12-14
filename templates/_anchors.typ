// Only queried during preview; never serialize node IDs into the output PDF.
#let selectable(id, body, lane: 0) = {
  if sys.inputs.at("outline", default: "") != "yes" { return body }
  [#metadata((id: id, edge: "start", lane: lane)) <folio-bullet>#body#metadata((id: id, edge: "end", lane: lane)) <folio-bullet>]
}

#let heading(id, body) = {
  if sys.inputs.at("outline", default: "") != "yes" { return body }
  [#metadata((id: id, edge: "start")) <folio-section>#body#metadata((id: id, edge: "end")) <folio-section>]
}
