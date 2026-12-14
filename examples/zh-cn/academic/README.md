# 苏致远 · 环境多模态 AI 博士申请 CV（简体中文示例）

**虚构案例**　8 张卡片 · 2 页平衡学术 CV · 期刊分隔线版式（深海蓝 `#294170`）

**两份输入**　[完整档案](profile.md) · [博士招募](target/vacancy.md) · [2 页 PDF](preview/resume.pdf)

## 01　正式默认美观字体搭配

不同于前两套采用霞鹜系列字体，本例示范**不依赖小众字体的正式默认学术搭配**：
- **姓名、章节与条目/论文标题：** `Noto Serif SC`（思源宋体 Variable）+ `Source Serif 4`，深海蓝 `#294170` 细分隔线，沉稳庄重。
- **正文、引文元数据与日期：** `Noto Sans SC`（思源黑体 Variable）+ `Source Sans 3`，在两页长文档中保持高辨识度与中性克制。

## 02　学术真实性与合作分工边界

- **公平评测扩写：** 详述 12 个监测站点、**4,800 对样本**的 70/15/15 冻结站点划分、720 对严格隔离测试集、校验和清单与 6 个基线统一评测协议。
- **合作分工透明：** 明确写清本人主导数据集策展、评估设计与撰稿，合作者陈启明负责模型架构实现与集群上全部 18 组训练运行。
- **状态诚实标注：** 手稿明确标为 `preprint`（预印本），长三角科技大学硕士学位标明“授位证明待核实”，未在 `cards/exp-msc.md` 中将待核声明改为已确认。

## 03　在本机复现

```powershell
Copy-Item -LiteralPath "examples/zh-cn/academic/vault" -Destination "../folio-zh-academic" -Recurse
node dist/index.js check-cards ../folio-zh-academic
node dist/index.js studio ../folio-zh-academic environmental-ai
```
