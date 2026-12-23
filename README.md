# dsh-phicoding · Philosophy Coding

把一套编码与设计准则做成**可执行的软约束 + 硬检查**。

- **6 个常驻技能**：写代码前给出设计/编码判断，交付前做软审查。
- **22 条内建规则**：由检查器按语法事实机械判定，不靠自觉。
- **项目适配层**：项目差异用配置表达，不改通用规则本体。
- **会话范围**：只把本次会话改动的违规算红，既有旧债不淹没新问题。

> 一句话锚：**最小完备，信息单向。**

---

## 核心功能

| 能力 | 作用 | 入口 |
| --- | --- | --- |
| **常驻技能** | 6 个 Agent Skills，覆盖总准则、框架设计、依赖等级、结构形态、Unity 生命周期、交付自审 | [`skills/`](dsh-plugins/dsh-phicoding/skills) |
| **硬检查器** | Roslyn 语法底座 + 22 条内建规则；只要求能解析语法，不要求工程可编译 | [`checks/phicoding.mjs`](dsh-plugins/dsh-phicoding/checks/phicoding.mjs) |
| **递进判定** | 6 个 META 阶段顺序执行；前序阶段红了，后续阶段与 profile/soft 标 `BLOCKED` | [`checks/tiers.mjs`](dsh-plugins/dsh-phicoding/checks/tiers.mjs) |
| **自动配置** | 首次运行推断 `trunk` / `variants` / `author`，生成 `.phicoding/config.json` 并打印依据 | [`checks/init.mjs`](dsh-plugins/dsh-phicoding/checks/init.mjs) |
| **项目适配层** | 补语义事实、命名策略、原子目录、强度、规则替换/新增/装饰 | [`checks/adapters.mjs`](dsh-plugins/dsh-phicoding/checks/adapters.mjs) |
| **会话范围** | `--session-begin` 拍基准，`--diff` 只判本次改动；改动按动作账归属 | [`checks/scope.mjs`](dsh-plugins/dsh-phicoding/checks/scope.mjs) |
| **框架自测** | 规则用合成工程/合成 facts 验证正反例，底座带自测 | [`checks/README.md`](dsh-plugins/dsh-phicoding/checks/README.md) |

---

## 快速开始

**依赖**：Node.js ≥ 18、.NET SDK ≥ 8（C# 底座首次运行编译，约 3 秒）。

```sh
# 全量检查（首次会自动生成 .phicoding/config.json）
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --root <项目根>

# 列出当前规则及分层（从文件和 tiers.mjs 派生）
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --list

# 重新推断项目配置
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --root <项目根> --init

# 单条规则探针（绕过递进门，只用于调试）
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --root <项目根> --only META_REF_LEVEL_01
```

会话范围模式：

```sh
# 会话开始：拍一次基准（只需一次）
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --root <项目根> --session-begin --session <会话 ID>

# 改动后：只把本次会话范围内的问题算红
node dsh-plugins/dsh-phicoding/checks/phicoding.mjs --root <项目根> --diff --session <会话 ID>
```

### 退出码与判定语义

| 退出码 | 含义 |
| --- | --- |
| `0` | 通过；但摘要仍可能带 `skip` / `WARN` / `off` / `adapter suppressed`，这些**不是绿** |
| `1` | 有红项；必须修复，不能当作完成 |
| `2` | 参数/配置/会话基准错误（例如 `--diff` 没有基准、项目没有支持的语言） |

规则进程自身的退出码是：`0` 通过、`1` 有问题、`3` 不适用（skip）。`skip` 只表示这条规则没判，**不算通过**。

---

## 规则总览

共 **22 条内建 C# 规则**：15 条 META、5 条 PROFILE、2 条 SOFT。默认启用 19 条；`META_DIR_CLASS_04`、`PROFILE_STYLE_04`、`PROFILE_FILE_01` 为 opt-in。

判定顺序：`META 6 阶段递进 → PROFILE → SOFT`。`PROFILE` 默认按 `error` 处理，可在项目配置中降为 `warn`；`SOFT` 永远只提示、不挡。

### META：结构与不变量（硬判，6 阶段递进）

| 阶段 | 规则 ID | 判什么 | 默认 |
| --- | --- | --- | --- |
| 1/6 引用无环 | `META_REF_ACYCLIC_01` | 具体实现图无环：看字段/属性持有（`holds`）与显式 `new`（`creates`），不看接口引用；装饰器持接口、状态宿主 `IState` 不入图，嵌套类型内部互指视为同一设计单元 | 开 |
| 1/6 引用无环 | `META_REF_ACYCLIC_02` | struct 参与的引用图无环；struct 是数据，但它的引用仍在依赖图中 | 开 |
| 2/6 引用等级 | `META_REF_LEVEL_01` | 引用档位：接口只能引接口；抽象只能引抽象；具体不得引子类。先扣掉实现契约要求的 `required` 引用，只判新增 `delta`；允许显式 `waive` 记录 plumbing 约束 | 开 |
| 3/6 目录无环 | `META_DIR_ACYCLIC_01` | 每条引用投影到最近公共父目录下的首个分歧 file/dir 单元；file↔file 交 SCC 规则；剩余单元图必须无环 | 开 |
| 4/6 目录归类 | `META_DIR_CLASS_01` | 类型引用图的每个强连通分量（SCC）必须落在同一代码目录；跨目录的环红 | 开 |
| 4/6 目录归类 | `META_DIR_CLASS_02` | 接口模块结构：`Interfaces/` 下只能放接口；顶层 `struct` / `record struct` / `enum` 放配置的原子目录（默认 `Models/`）；抽象类不得放 `Interfaces/`；工程没有 `Interfaces/` 时 `exit 3` | 开（`directoryModel`） |
| 4/6 目录归类 | `META_DIR_CLASS_03` | H4a：同一目录里同一概念接口的实现 ≥ 2 且还有别的接口实现，应拆到概念实现目录；原子数据目录豁免；抽象类不算实现 | 开（`directoryModel`） |
| 4/6 目录归类 | `META_DIR_CLASS_04` | 纯数据约束：`record` / 密封数据类带行为算角色错误；数据字段指向接口或行为类不算纯数据；`struct` 默认视为数据 | 关（`dataPurity`） |
| 5/6 模块接口 | `META_SURFACE_01` | 接口纯度：接口签名只能出现接口和纯数据，不得泄漏具体/抽象行为类 | 开 |
| 5/6 模块接口 | `META_SURFACE_02` | 行为类接口覆盖：模块内每个行为类必须有接口；未采用模块标准时只检查抽象类；数据、工具、扩展、嵌套细节、组合根除外 | 开（`conceptProgramming`） |
| 5/6 模块接口 | `META_SURFACE_03` | 模块内 class 数据概念必须有接口；外部 `PureDTO` 不要求接口 | 开（`conceptProgramming`） |
| 5/6 模块接口 | `META_SURFACE_04` | `PureDTO` 隔离：模块可以引用外部 DTO，但 DTO 不能回引模块内类型 | 开 |
| 5/6 模块接口 | `META_SURFACE_05` | 模块单向：父模块→子模块禁止；模块→模块外边界/组合根禁止；子→祖先允许；非祖先模块间允许但模块图不得成环 | 开 |
| 6/6 命名 profile | `META_NAMING_01` | 命名范式：接口 `I` 开头、枚举默认不强制前缀（显式配置 `naming.enum.prefix` 才要求，如 `E`）、特性 `Attribute` 结尾、异常 `Exception` 结尾、扩展类 `Extension` 结尾；只扩展一个本工程类型时以该类型名开头 | 开（`naming`） |
| 6/6 命名 profile | `META_NAMING_02` | UE 类型前缀：Actor `A`、UObject `U`、结构体 `F`、Slate `S`、模板 `T`；只约束带 `UClass`/`UStruct` 属性或继承 UE 内建基类的类型，纯 C# 类型豁免；工程里没有 UE 类型时按不适用跳过 | 开（`naming`） |

### PROFILE：项目/语言风格（半硬）

| 规则 ID | 判什么 | 默认 |
| --- | --- | --- |
| `PROFILE_STYLE_01` | 主干不出现 `else`；按语法事实判，注释/字符串里的 `else` 不算 | 开（`noElse`） |
| `PROFILE_STYLE_02` | 注释必须是可追溯记录：`// [作者 日期 key=value] 原因`；`author`/`date`/`reason` 必填，字段表封闭，未知键报错 | 开（`comments`） |
| `PROFILE_STYLE_03` | 超过 20 行的方法/类，内部至少有一行空行；多行字符串/注释中的空行不算 | 开（`blankLines`） |
| `PROFILE_STYLE_04` | 不出现 `switch`；属于项目/个人风格，默认关闭 | 关（`noSwitch`） |
| `PROFILE_FILE_01` | 一个文件只允许一个顶层 `class`/`record`；嵌套类型不计数，`partial` 同名声明视为同一个类型，同名泛型伴生类默认豁免 | 关（`oneTypePerFile`） |

### SOFT：设计审查（只提示，不挡）

| 规则 ID | 判什么 |
| --- | --- |
| `SOFT_DESIGN_01` | 不得持有具体实现：字段/属性/事件可持接口、纯数据或外部事实，但持有具体项目实现会泄漏依赖 |
| `SOFT_DESIGN_02` | 构造边界：`new Concrete()` 只允许在组合根、扩展类，或每个目标类型唯一一个 owner/构造点；同一具体类型出现第二个构造点会提示 |

---

## 设计

### 1. 总体分层

```text
skills/                      软约束：写代码前读，交付前自审
    │
    ▼
checks/phicoding.mjs         CLI：语言发现 → 底座 → 规则 → 分层 → 范围判定
    │
    ├─ .cs/facts/            语法底座：Roslyn 语法树 → facts.json（只解析，不判断）
    ├─ .cs/model.mjs         模型：角色、关系、契约/实现/模块三张图
    ├─ .cs/rules/            规则：一条规则一个独立进程，读 facts 判断
    ├─ tiers.mjs             分层清单：6 个 META 阶段 + PROFILE + SOFT
    ├─ adapters.mjs          项目适配层：补事实、命名、目录、强度、替换/新增/装饰
    └─ scope.mjs             会话范围：基准快照 + 动作账 → 红/灰/软
```

核心边界：

- **底座只解析**：`facts` 产出类型、引用、角色、关系、空行、`else`、`switch`、`new` 等语法位置事实；规则不碰 Roslyn，换语言只换底座目录。
- **规则清单从文件派生**：`tiers.mjs` 负责分层与顺序；CLI 扫目录得到规则集合，不维护第二份手写清单。
- **规则是独立进程**：每条规则一个脚本，退出码 `0/1/3`，可单独运行、单独测试。
- **模型只分类一次**：`model.mjs` 把类型分成 `Data / Interface / Abstract / Concrete / Utility / Extension / Root`，关系分成 `uses / holds / creates / implements`，图分成 `contract / implementation / module`。
- **底座失败/零类型是失败**：扫不到类型、底座编译失败都会报红，不会变成“没有违规”。

### 2. 三层判定与递进

| 层 | 强度 | 行为 |
| --- | --- | --- |
| **META** | 硬 | 6 个阶段顺序执行；前一个阶段有红项，后续 META 阶段及 PROFILE/SOFT 全部标 `BLOCKED`，不把没跑的规则报成通过 |
| **PROFILE** | 半硬 | 默认 `profile.mode=error`；项目可设 `warn` 降为警告；被 `profiles.<lang>.enable` 关闭的规则不运行 |
| **SOFT** | 软 | 只打印 `soft` 提示，不改变通过/失败 |

几个不能折叠的结果：

- `--only` 是单规则探针，绕过递进门，只用于调试，不能代替完整检查。
- 关闭的规则不运行；整个阶段关闭时输出 `SKIP ...（项目 profile 未启用）`。
- `WARN`、`off`、`adapter suppressed`、`BLOCKED`、`UNKNOWN` 都会保留在报告中，**不算 `green`**。
- 没有可定位 finding 的失败一律算红，不能因为“找不到行号”被软化。

### 3. 项目适配层

项目差异进入 `.phicoding/adapter.json`，不进入通用规则：

```json
{
  "id": "wy-ue",
  "engine": "unreal",
  "naming": { "interface": { "prefix": "I" } },
  "placement": {
    "cs": {
      "atoms": { "enum": ["Enums"], "struct": ["Models"], "recordstruct": ["Models"] },
      "nested": { "enum": { "allow": true, "scope": "containing" } }
    }
  },
  "rules": {
    "severity": { "META_NAMING_02": "warn" },
    "add": ["./rules/WY_NAMING_01.mjs"]
  }
}
```

适配层可以做六件事：`facts` 补语义事实、`naming` 给命名策略、`placement` 配原子目录与嵌套 enum 范围、`severity` 调强度、`replace` 替换允许覆盖的规则、`decorate` 做带 trace 的装饰；`add` 新增项目规则。结构性规则在 `tiers.mjs` 里受保护（`META_REF_ACYCLIC_01/02`、`META_REF_LEVEL_01`、`META_DIR_ACYCLIC_01`、`META_DIR_CLASS_01..03`），适配层不能替换。

项目语言 profile 放在 `.phicoding/config.json`，例如：

```json
{
  "trunk": "Core/",
  "variants": ["Data/"],
  "author": "wlxms",
  "profile": { "mode": "warn" },
  "profiles": {
    "cs": {
      "enable": {
        "noSwitch": true,
        "dataPurity": true
      },
      "oneTypePerFile": true
    }
  }
}
```

`enable` 开关对应关系：`naming`、`directoryModel`、`conceptProgramming`、`noElse`、`noSwitch`、`comments`、`blankLines`、`dataPurity`。`oneTypePerFile` 直接写在 `profiles.cs.oneTypePerFile`；`PROFILE_FILE_01` 默认关闭，未启用时不运行。

### 4. 会话范围：只判这次动过的

既有工程可能早就有大量旧债，全量判会全红，等于没有信息。`--diff` 把判定收窄到本次会话范围：

```text
基准快照（--session-begin）    改动比对（sha256，不依赖 mtime）
        │                              │
        └──────────────┬───────────────┘
                       ▼
              动作账 ledger（归属本次会话）
                       ▼
       红：范围内，或失败但无定位
       灰：文件改过，但不在本会话账里
       软：改动范围外的既有违规
```

- 没有基准跑 `--diff` 直接 `exit 2`，不静默降级成全量或空范围。
- 已有基准时再次 `--session-begin` 会被拒绝，除非 `--force`。
- 没有 ledger 时，所有改动都算本次会话的；有 ledger 时，账外改动归灰。
- 摘要必须自报 scope：`PHICODING=OK (scope)` 与全量 `PHICODING=OK` 含义不同。

### 5. 扩展方式

| 想加 | 改哪 |
| --- | --- |
| 一条规则 | 在 `checks/.cs/rules/<族>/` 放一个 `<LEVEL>_<MODULE>_<CODE>.mjs`；清单与顺序从路径和 `tiers.mjs` 派生 |
| 新角色/关系 | 先在 `.cs/model.mjs` 派生事实，再加规则；规则不直接解析源码 |
| 接口模块目录规则 | 在 `checks/layout.mjs` 加纯函数 check，再加一个薄壳规则和 `layout.test.mjs` 用例 |
| 一种新语言 | 新增 `.<ext>/facts/` 底座，规则层保持语言无关 |
| 一种新语法事实 | 改对应语言的底座；这是 C# 规则唯一需要改 C# 代码的地方 |

---

## 插件技能

| 技能 | 何时加载 |
| --- | --- |
| `phicoding` | 任何写代码、改代码、评审、做设计决策的任务；总入口与路由 |
| `phicoding-design` | 设计框架/抽象/分层，判断该不该抽 |
| `phicoding-level` | 依赖方向、信息等级、注入太深、底层需要上层信息 |
| `phicoding-shape` | 注册表、事件、管线、管理器、修正系统 |
| `phicoding-unity` | Unity 组件、生命周期、全局管理器 |
| `phicoding-check` | 收尾自审或评审别人的代码：硬检查 + 软审查 |

插件根目录 [`AGENTS.md`](dsh-plugins/dsh-phicoding/AGENTS.md) 是强制执行契约：写代码前读技能，改完跑完整检查器，`exit 0` 才算完成；`exit 1` 修到通过，`exit 3` 说明原因并继续软审。禁止用 `--only`、删规则、放宽 profile、伪造 waiver 或改测试期望绕过检查。

---

## 安装

### DeepSeek Harness 插件

```sh
dsh plugin --profile <profile> add <dsh-phicoding 插件目录>
```

宿主行把技能注册进 `ctx.skills` 的全局层，所以它能被每个 agent preset 的作用域链合并——这就是“常驻”的机制保证。

### VS Code Copilot（全局安装）

```powershell
# Windows
irm https://raw.githubusercontent.com/wlxms/dsh-phicoding/main/install-copilot.ps1 | iex
```

```sh
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/wlxms/dsh-phicoding/main/install-copilot.sh | sh
```

同一个脚本也是更新器：比对内容指纹，没变化不改，有变化整份替换并打印新旧指纹。

```powershell
.\install-copilot.ps1              # 更新
.\install-copilot.ps1 -Force       # 指纹相同也重装
.\install-copilot.ps1 -Uninstall   # 卸载
```

### 本地开发：让 Copilot 跟随当前工作区

```powershell
pwsh -NoProfile -File .\link-copilot.ps1          # 用目录 junction 链接到本仓库
pwsh -NoProfile -File .\link-copilot.ps1 -Unlink  # 解除链接
```

链接模式会拒绝 `install-copilot.ps1` 覆盖，避免追进链接删到仓库文件；要回到普通安装，先解除链接再安装。

---

## 验证与自测

仓库自带检查器测试位于 [`checks/*.test.mjs`](dsh-plugins/dsh-phicoding/checks)，用合成 facts/合成工程注入反例，不依赖任何验证载体：

```sh
cd dsh-plugins/dsh-phicoding
node scripts/verify-provider.mjs      # 技能 frontmatter + provider 加载验证
node checks/tiers.test.mjs            # 分层清单完整性与顺序
node checks/progression.test.mjs      # META 递进与 BLOCKED
node checks/rules.test.mjs            # 角色/关系/契约规则
node checks/layout.test.mjs           # 接口模块与目录规则
node checks/scope.test.mjs            # 会话范围与红/灰判定
```

`checks/README.md` 记录了各规则的正反例约定和已知边界。

---

## 仓库结构

```text
dsh-plugins/dsh-phicoding/      插件本体：技能 + 检查器 + Copilot 套件构建
.spine-game/                    验证载体①：DND 式中国风 MUD 文字游戏
.spine-equip/                   验证载体②：装备系统 v3（旧检查器）
.spine-equip-migrated/          验证载体②的接口模块迁移版
.spine-test/                    验证载体③：buff 系统
install-copilot.ps1 / .sh       Copilot 全局安装/更新脚本
link-copilot.ps1                本地工作区链接模式
```

验证载体都是真实跑通的工程；`.spine-equip-migrated` 是 `.spine-equip` 的迁移对照，不是第四个独立载体。

## 文档

| 文件 | 内容 |
| --- | --- |
| [`dsh-plugins/dsh-phicoding/README.md`](dsh-plugins/dsh-phicoding/README.md) | 插件安装、技能、适配层与 Copilot 套件 |
| [`dsh-plugins/dsh-phicoding/checks/README.md`](dsh-plugins/dsh-phicoding/checks/README.md) | 检查器维护者文档：架构、规则契约、扩展方式、已知边界 |
| [`phicoding-interface-modules.md`](phicoding-interface-modules.md) | 接口模块：目录分层、聚合根与组合根、硬检查与软审口径 |
| [`phicoding-interface-modules-handbook.md`](phicoding-interface-modules-handbook.md) | 接口模块落地执行手册：迁移顺序、命令、常见红与改法 |
| [`phicoding-interface-root.md`](phicoding-interface-root.md) | 接口根的推导与被推翻的旧条文 |
| [`.spine-equip-migrated/MIGRATION.md`](.spine-equip-migrated/MIGRATION.md) | 接口模块迁移样本与行为验证记录 |
| [`RECOVERY.md`](RECOVERY.md) | 产物被清空后如何从会话记录恢复 |
| [`DSH-STORE.md`](DSH-STORE.md) | DSH Store 提交说明与 Profile 验收 |

## 已知边界

- 底座按**语法位置**判引用，不做语义符号解析；变量名恰好等于类型名时可能多一条边。
- `using` 记入 facts，但不算类型引用；文件头注释不检查。
- `blankLines` 是行号事实，不是缩进模型；空行规则证明“长块里有边界”，证明不了“分组切得对”。
- `delegate` 尚未进入 facts，相关目录/接口纯度问题归软审。
- 工程没有 `Interfaces/` 时，`--diff` 可从改动文件的共享目录根推断模块；`META_SURFACE_02` 的覆盖判定仍以采用模块标准为前提。
- 接口是否覆盖抽象的完整抽象面、两个无关类型之间是否该有依赖、主干/聚合根的设计意图，机器判不了，归哲学法官软审。
- `.spine-equip` 尚未迁移到 `.phicoding` 配置，仍使用旧 PowerShell 检查器。

More details: [`checks/README.md`](dsh-plugins/dsh-phicoding/checks/README.md)。
