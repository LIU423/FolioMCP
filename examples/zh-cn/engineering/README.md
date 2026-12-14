# 周明远 · 数据质量工程师

**虚构案例**　[完整档案](profile.md) · [岗位说明](target/vacancy.md) · [一页定稿 PDF](preview/resume.pdf)

周明远在海外主修信息系统，申请杭州的数据质量工程师校招岗位。AI 助手从七门课中选出数据库系统、软件测试和分布式系统，省去写作辅导和离线原型。首稿已经是一页。用户审阅后希望更充分地利用留白，讲清与招聘要求直接相关的工作。

## 助手回查了哪些材料？

| 岗位要求 | 定稿如何展开 | 依据 |
| --- | --- | --- |
| SQL 验证与合并前检查 | 4 张表、18 条断言，覆盖唯一性、非空、时序和外键。为每条断言配置报错信息，只对变更涉及的表运行回归测试，失败时阻止合并。 | [断言](vault/raw/records.pdf#page=1) · [持续集成](vault/raw/records.pdf#page=2) |
| 异常事件回放 | 固定随机种子，复现迟到、重复和乱序。比对事件发生时间与入库时间，检查窗口聚合和去重结果。验证范围限于合成数据。 | [回放工具](vault/raw/portfolio.pdf#page=1) · [测试记录](vault/raw/records.pdf#page=4) |
| 数据新鲜度监控 | 周明远为两个数据集提出阈值、编写中英文排查手册，协同核对日志。平台工程师编写并部署 Airflow 工作流。 | [分工记录](vault/raw/records.pdf#page=5) |

## 同一页里改了什么

| 本机实测 | 首稿 | 定稿 |
| --- | --- | --- |
| 稿件 | [正文](vault/variants/data-quality-review/content.yaml) · [版式](vault/variants/data-quality-review/layout.yaml) | [正文](vault/variants/data-quality/content.yaml) · [版式](vault/variants/data-quality/layout.yaml) |
| 页数 | 1 | 1 |
| 可排版高度使用比例 | 75.7% | 91.4% |
| 基础字号 | 10.6 pt | 11 pt |
| 中文正文字号 | 10.2 pt | 10.6 pt |
| 证据引用 / 追踪告警 | 18 / 0 | 19 / 0 |

两版均保留 18.2 mm 页边距、相同的行距设置与条目间距。字号变化会影响换行和实际行高。不同字体环境下的页数和留白可能有差异。

![首稿与定稿的单页对照](../../../docs/images/before-after.zh-CN.png)

## 在 Studio 切换两版

在已构建的仓库根目录打开 PowerShell，复制到一个新目录。

```powershell
$copy = '../folio-zh-eng'
if (Test-Path -LiteralPath $copy) { throw 'Choose a new folder.' }
Copy-Item -LiteralPath 'examples/zh-cn/engineering/vault' -Destination $copy -Recurse
node dist/index.js check-cards $copy
node dist/index.js studio $copy data-quality-review
```

打开终端给出的本机链接，从顶部版本菜单将首稿 `data-quality-review` 切换到定稿 `data-quality`。`general-draft` 是另存的通用稿，未参与这次对比。停止 Studio 后可运行 `node dist/index.js trace $copy data-quality` 检查定稿引用，用 `node dist/index.js export $copy data-quality` 导出 PDF。
