# 林疏月 · 策展助理（简体中文示例）

**虚构案例**　7 张卡片 · 1 页 · 期刊分隔线版式（酒红 `#823830`）

**两份输入**　[完整档案](profile.md) · [岗位说明](target/vacancy.md) · [1 页 PDF](preview/resume.pdf)

## 01　字体与版式搭配

本例采用温润书卷感的**霞鹜系衬线/楷体混排**：
- **姓名与章节标题：** `LXGW WenKai`（霞鹜文楷）+ `Source Serif 4`，配酒红细分隔线（`journal-ruled`）。
- **条目主标题：** `Noto Serif SC`（思源宋体粗体）+ `Source Serif 4`，提供清晰字重层级。
- **正文、副标与日期：** `LXGW Neo ZhiSong Plus`（霞鹜新致宋）+ `Source Sans 3`，中英字号微调齐高（中文 `10.3 pt` / 英文 `10.6 pt`）。

## 02　选材取舍与针对性扩写

- **选课：** 从 6 门主修课中挑出《博物馆藏品编目》《展览叙事与文本写作》，其余 4 门留在资料库。
- **删减：** 略去与策展编目主线弱相关的《河岸独立书店兼职店员》，待核讲座记录保持 `pending` 不写入正文。
- **扩写：** 依据 `raw/records.pdf` 将“协助整理档案”细化为逐份核对 **32 份藏品档案**、分列“可据原件更正”与“待进一步查证”清单交策展人复核，并补全 8 件展品双版本展签初稿与 46 张图库影像受控关键词试点。

## 03　在本机复现

在源码根目录构建后，将本例资料库复制到仓库外运行（查看 [全部示例说明](../../README.md#run-case)）：

```powershell
Copy-Item -LiteralPath "examples/zh-cn/arts/vault" -Destination "../folio-zh-arts" -Recurse
node dist/index.js check-cards ../folio-zh-arts
node dist/index.js studio ../folio-zh-arts curatorial-assistant
```
