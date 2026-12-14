# FolioMCP 测试夹具

`sample-vault/` 内的身份、机构、论文、经历和联系方式均为虚构。`raw/papers/tidal-notes.pdf` 是含可提取文本的合成原始素材。

| Variant | 文案 | 排版 | M1 验收目标 |
| --- | --- | --- | --- |
| `coastal-data-engineer` | 英文工业简历 | 同目录 `layout.yaml` | SVG 和 PDF 各一页 |
| `estuary-research-cv` | 中英混排学术 CV，主语言为 `zh` | 模式默认值 | 正常输出多页 |

验证超页时，先复制整个 `sample-vault/` 到临时目录，再用 `m1/industry-overflow/content.yaml` 替换副本中的 `variants/coastal-data-engineer/content.yaml`。该样例沿用原 slug 和布局，并保留已有节点 ID。M1 使用真实 Typst 渲染验证页数和 `overflow` 状态。
