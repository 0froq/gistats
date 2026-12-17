# ui 决策

Layer A 文档结构与分组，B 组件补全，C 状态与公开边界，D 文档表面，E 组件表面规则。

## A1  文档分组收成六组
status: settled
evidence: docs/app/utils/components.ts 的 SECTIONS 改前是 foundation/chrome/control/pattern 四组，i18n 只有 form/prose 两个标签，构建产物侧边栏直接显示原始 id；改后 15 个概念全部覆盖、兜底组为空，构建产物侧边栏与目录页渲染 Form/Overlay/Navigation/Display/Feedback/Utilities，中文页是表单/浮层/导航/展示/反馈/工具
decision: 六组 form/overlay/navigation/display/feedback/utilities，组 id 与 i18n key 一一对应，三语标签

## A2  select 与 date 是否从 form 拆出独立组
status: settled
edges: needs->A1, raised-by->A1
evidence: Chakra 单列 Collections（Combobox/Listbox/Select/TreeView）和 Date and Time；MUI 把 Select 放 Inputs；Reka 把 Select 放 Form、日期单列 Dates；我们 select 目录 4 个组件、date 目录 2 个
decision: 拆。select 与 date 各自成组，两个组都给后续组件留位置

## A3  目录名是否与分组名对齐
status: settled
edges: blocks->A2
evidence: 目录名即 URL（/components/select/select），docs/app/utils/component-files.ts 用目录名生成 concept 与路由；改名要连带 .md stem、.md 里的 usedBy、站内链接一起动
decision: 目录名不动，组名沿用目录名，URL 保持 /components/<concept>/<name>

## A4  select 组里补哪些组件
status: settled
edges: blocks->A2, raised-by->A2
evidence: 我们 select 现有 4 个（Combobox/Pick/ScrollSelect/Select）；Chakra 的 Collections 是 Combobox/Command/Listbox/Select/TreeView；Reka 的 Form 里有 Autocomplete/Combobox/TagGroup/TagsInput/PinInput；Base UI 有 Autocomplete/Combobox
decision: 按 Listbox、Command、TagsInput、TreeView 的顺序补

## A5  date 组里补哪些组件
status: settled
edges: blocks->A2, raised-by->A2
evidence: 我们 date 现有 2 个（Calendar/DatePicker）；Reka 的 Dates 有 12 个（Calendar/DateField/DatePicker/DateRangeField/DateRangePicker/RangeCalendar/TimeField/TimeRangeField/MonthPicker/MonthRangePicker/YearPicker/YearRangePicker）；Chakra 是 Date Input/Date Picker/Calendar
decision: 按 RangeCalendar 加 DateRangePicker、TimeField、MonthPicker 与 YearPicker 的顺序补

## A6  单概念组是否省略概念层
status: settled
edges: blocks->A2, raised-by->A2
evidence: 拆完 8 个组里 select/date/overlay/feedback/utilities 五组各只有一个概念，侧边栏会读成 Select → select → Select/Combobox/Pick/ScrollSelect；docs/app/utils/components.ts 的 componentSections() 现在固定输出 section → concept → item 三层
decision: 单概念组省略概念层，组标题直接挂组件

## B1  第一档缺口先补哪几个
status: settled
edges: needs->A1
evidence: 六个库的侧边栏对比：布局原语、AspectRatio、Typography、ScrollArea、Menubar、NavigationMenu、Toolbar 几乎人人都有，我们 60 个导出里一个都没有；InputOTP、Rating、Stepper、TreeView、Splitter、Command、Carousel、Chart 多数库有
decision: 先补布局原语与 Typography，之后按 ScrollArea、InputOTP、Rating、Stepper 排队

## B2  布局原语用什么形态交付
status: settled
edges: blocks->B1
evidence: 现有组件都是 class 加 CSS，例如 .ui-field 自己写 grid/gap/max-width；docs 站自己写了 24 处 display:grid 或 flex
decision: 做成组件，gap 收任意 CSS 长度、默认 0，先出 Stack、Grid、AspectRatio

## B3  Typography 是否进库
status: settled
edges: blocks->B1, supersedes->B4
evidence: 库里只有 --ui-font-display/text/meta 三个 token，没有 Text/Heading；docs 站自己写 l-page-title 等排版，46 处 font-size
decision: 按 Nuxt Content 的 HTML 标签 prose 清单实现：Prose 容器管块间节奏，元素组件自带排版，命名对齐 ProseA/ProseBlockquote/ProseCode/ProseEm/ProseH1-H6/ProseHr/ProseImg/ProseKbd/ProseLi/ProseOl/ProseP/ProsePre/ProseStrong/ProseTable/ProseTbody/ProseTd/ProseTh/ProseThead/ProseTr/ProseUl；Nuxt UI 的 ProseCallout/Card/Tabs 这类组合件不进这一批

## C1  reviewed 状态怎么推进
status: settled
evidence: 100 个 .md 是 ai-draft（50 个组件乘 2 种语言），reviewed 只有 3 个组件（Menu/Pick/Select），stable 6 个（button 家族、CodeBlock、Toggle）
decision: 维护者手动 review，只有他点名之后才把 designStatus 改成 reviewed

## C2  内部实现组件的公开边界
status: settled
evidence: 4 个内部组件（FloatingWindow/MenuItems/DialogFrame/ContextMenuState）已进 index.ts 导出，8 个 .md 标了 internal: true，构建产物页面显示 Internal 徽章和 usedBy 那句话
decision: 实现抽象的组件也公开导出，.md 用 internal 加 usedBy 标记，页面只做提示不做隔离

## D1  概念页与侧边栏用原始 id 当标题
status: settled
edges: needs->A1
evidence: 构建产物侧边栏的概念项是 button/checkbox/date/field/select 等原始 id，中文和日文页面同样；i18n 里没有 components.concepts 键
decision: 概念 id 保持英文并继续当 URL，导航与标题显示本地化标签，新增 components.concepts 键

## B4  通用 Text 与 Heading 是否还做
status: dropped
evidence: Prose 只覆盖内容区的标签排版，页面级标题与导语现在由 docs 站手写（PageHead.vue 的 l-page-title、l-lede）；Chakra 的 Typography 里有独立的 Heading 与 Text，MUI 用一个 Typography 组件，Radix 与 Base UI 都不提供

## P1  组件设计从外观切入
status: settled
evidence: 维护者要求先看外观，数据结构与兼容问题在过程中由他提出；现有 reviewed 语言（十二个 token、四档字号、状态阶梯、转角标记）只描述外观，不描述 API
decision: 每个组件先给外观（组件加 demo 摆到站上），维护者看过再定 API 与数据结构，.md 里的 props 先按最小写、之后随他的要求改

### 外观审查批次

共享表面决定批次，顺序按「谁被谁继承」排。

| 批次 | 成员 | 为什么这一批 |
| --- | --- | --- |
| 0 基准复核 | Button、IconButton、ToggleButton、ToggleIconButton、Toggle、Menu、Select、Pick、CodeBlock | 已经 reviewed/stable，是其余组件的判断标准，先确认还作数 |
| 1 字段表面 | TextInput、TextArea、NumberInput、FileUpload、FormField、Slider，加 Select 触发、Combobox 输入、DatePicker 触发与原生形态 | 十件穿同一个字段表面，改一处全动 |
| 2 列表窗口与行 | FloatingWindow、MenuItems、Menu、ContextMenu、Select 列表、Combobox 列表、Pick、ScrollSelect | 一个窗口两档、一套行语言，胶囊与 6% 底色共用 |
| 3 动作框 | Button、IconButton、ToggleButton、ToggleIconButton | 虚线框、当前色、转角标记，四个共用一套 |
| 4 选择标记 | Checkbox、RadioGroup、Choice、Toggle、WordSwap | 方框、圆框、词的线和圈，都在表达「选中」 |
| 5 模态外壳 | DialogFrame、Dialog、AlertDialog、Drawer | 一个外壳四个用法，标题、关闭、页脚共用 |
| 6 浮层面板 | Tooltip、HoverCard、Popover、DatePicker 面板 | 都要接到 FloatingWindow 的 panel 档，现在那档没人用 |
| 7 正文排版 | Prose 加 25 个元素组件 | 一套排版，26 个一起看才看得出节奏 |
| 8 导航 | Sidebar、Navigation、Breadcrumb、Tabs、Pagination | 都在同一行里表达位置与层级 |
| 9 展示 | Table、GridTable、Card、Badge、Avatar、Separator、Paper、CodeBlock | 静态内容，共用细线与 2px 圆角 |
| 10 反馈 | Alert、Toast、ToastRegion、Banner、EmptyState、Progress、Skeleton、Spinner | 状态与占位，共用一个声音 |
| 11 日期 | Calendar、DatePicker 面板之外的部分 | 月视图与翻页箭头自成一体 |
| 12 工具 | UiDevtools | 开发期组件，最后看 |

## P2  外观审查按共享表面分批
status: settled
evidence: 85 个导出里，十一个组件穿同一个字段表面、九个共用列表窗口与行、四个共用动作框、七个共用选择标记、四个共用一个模态外壳；逐个审会重复同一套判断，分批审改一处就能一起验
decision: 按共享表面分十二批审，批次 0 先复核已经 reviewed/stable 的九个基准件，之后 field 表面、列表窗口与行、动作框、选择标记、模态外壳、浮层面板、正文排版、导航、展示、反馈、日期、工具；批次内仍一个一个过，改动落在批次共用规则上

## E1  动作框的表面语言
status: settled
edges: needs->P2
evidence: Button 原本是 1px dashed currentColor，IconButton、ToggleButton、ToggleIconButton 和 FileUpload 的选择按钮都是同一句；EmptyState 用虚线画拖放区，Pick 与 Toggle 用虚线下划线表示可点文字
decision: 实线细描边表示可点的框，虚线只留给占位与可编辑文字。四个按钮和 FileUpload 的选择按钮改实线，EmptyState、Pick、Toggle 不动。Button 已改，其余三个按钮在各自那一站改

## E2  组件的尺寸单位
status: settled
edges: needs->E1
evidence: Button 原来是 2px 8px，14px 下是 0.29em/0.71em，32px 下变成 0.125em/0.31em；rem 跟根字号走不跟组件字号走；Button 原本已经用 em 写 gap 与 success 的 clip-path
decision: 内距、间隙、角标用 em 并落在 0.25em 网格（Button 为 0.25em 0.75em，角标 0.25em）；描边、圆角、按下位移仍用 px；行高在组件内写死

## E3  圆角形状用超椭圆
status: settled
edges: needs->E1
evidence: corner-shape 在 Chrome/Edge 139+ 与 Firefox 162 可用，Safari 至今不支持只有 TP；--ui-radius 三档是 1px/2px/10px，10px 档才看得出差别；tokens.css 已有 .ui 与 .ui * 的全局规则先例
decision: 默认超椭圆，在 tokens.css 对 .ui 与 .ui * 声明 corner-shape: squircle，组件不单独声明；Safari 退回 border-radius 的圆弧，维护者认为这个不一致可以接受

## E4  结构差异用 flavor 而不是 boolean
status: settled
edges: needs->P1
evidence: IconButton 用 frame: boolean 表示有无框，ToggleIconButton 同样；boolean 只能表达两档，第三档就要再加一个 prop，而且无法约束各档必须共用 token
decision: 改用字符串 flavor，取值 `framed` 与 `bare`，每个 flavor 的样式都从同一批 token 生成，不新增颜色或字号字面值；在 IconButton 那一站落地

## E5  调用方覆盖组件外观
status: settled
evidence: 库里所有真组件都是单根，Vue 自动把 class 与 style 合到根元素；组件样式没有一处 !important，内联 style 直接赢；scoped 选择器是 .ui-button[data-v-x]，特异性 0,2,0，普通类名 0,1,0 盖不过
decision: 不做 styleOverwrite prop，文档写明用内联 style 覆盖，类名覆盖要调用方自己提特异性

## E6  Button 的 type prop
status: settled
evidence: 原生 button 在 form 内默认 submit，Button 还要跑 action；实测没有任何调用方传过 type
decision: 保留 type prop，默认 button

## E7  Button 的 resetAfter prop
status: settled
evidence: useAction 第二参数默认 900，Button 只是转发；CodeBlock 的同名 prop 是剪贴板反馈时长 1600，属于另一件事
decision: 删 Button 的 resetAfter，IconButton 下一个删，CodeBlock 保留

## E8  浅色模式小字的对比度
status: settled
edges: needs->P2
evidence: 实测 light muted/bg 3.39:1、accent 3.57:1、danger 3.98:1、success 3.33:1、info 3.36:1、caution 1.73:1，深色模式全部 5.8 以上；muted 用在真正的阅读文字上（首页 lede 16-19px、blockquote、表格头、11px 标签），accent 的一百多处里绝大多数是 focus 描边、填充与下划线，只有八处当文字色
decision: 按用途分两类。当文字的一律压到 AA：muted #85837c→#6f6d66（4.63）、danger #cb4d50→#b8403f（4.88）、success #38964d→#2a7a3c（4.75）、info #009392→#007a79（4.62）。accent 与 caution 是图形色：浅色下分别是 3.57 和 1.73，只在 ≥24px 或 ≥18.66px 粗体时允许当文字，小字换 fg 或 danger。caution 试过压到 #7a6600（5.03），维护者认为丢了黄色的意思，退回 #dbb800，黄色在浅米底上物理上做不到 4.5:1。深色模式全部不动，caution 深色 9.76 可以直接当文字

## E9  ToggleIconButton 按下态的 caution 字色
status: settled
edges: needs->E8
evidence: ToggleIconButton.vue 的按下态字色只在 frame=false 时走 tone，带框的本来就用 fg；caution 当字色在浅色下是 1.73:1；bare 按下时既无描边也无底色，tone 全靠字色，所以「字色一律用 fg」会把 tone 完全抹掉；四种改法已在 /review/tokens 里并排看过
decision: 新增 `--ui-caution-text`，浅色 #8f7a00（3.79:1，低于 4.5 但过 3:1 的大字门槛，维护者看过 11px 到 24px 的字样后选定，有意保留它的黄），深色沿用 #dbb800；组件把 surface 用的 `--toggle-icon-tone` 和字形用的 `--toggle-icon-tone-text` 分开，只有 caution 两档不同；契约从 19 涨到 20，这是唯一一个为文字单开的颜色 token，不照此给其他色再开


## E10  图标按钮的尺寸与覆盖
status: settled
edges: needs->E2
evidence: IconButton 原来是 36px 框配 20px 图标，ToggleIconButton 的图标由调用方给 1em，两个图标按钮的图标占比本来就不一致；组件 CSS 里的固定 px 会盖掉 svg 上的 width 属性，调用方改不了图标大小
decision: 框 2.5em（14px 下 35px），图标 1.25em，两者都在 0.25em 网格上；图标尺寸走私有变量 `--ui-icon-button-glyph-size` 与 `--ui-toggle-icon-button-glyph-size`，默认 1.25em，调用方用内联 style 覆盖；在按钮上设 font-size 可以等比缩放框和图标

## E11  bare 按钮的悬停反馈
status: settled
edges: needs->E1
evidence: bare 变体在任何状态都没有框和底色，悬停时只有图标从 muted 变 fg，反馈过弱
decision: bare 的 hover 与 focus-visible 加一层淡底，两个图标按钮一致；先用 `--ui-faint`，维护者认为太重，改成 6% 的 `--ui-fg` 混合（已收进 `--ui-wash`，见 E12）

## E12  悬停淡底色收进 token
status: settled
edges: needs->E11
evidence: `color-mix(in srgb, var(--ui-fg) 6%, transparent)` 在组件里出现 11 次（菜单行、选项行、高亮行、骨架、侧栏、开发面板、两个 bare 图标按钮），全是同一个语义：铺在背景上的一层淡墨；调一次要改 11 处
decision: 新增 `--ui-wash`，值就是那个 6% 混合，11 处全部改成读它；4% 与 9% 两档暂留字面值，轮到各自批次时再决定要不要也收

## E13  按下态的 tone 落在文字上
status: settled
edges: needs->E11
evidence: 带框的 ToggleButton 与 ToggleIconButton 原来只用 10% 的 tone 淡底表达按下态，边框又从浅线跳成实黑，两者都不是色调；六个 tone 并排看几乎分不出来；维护者要求把 tone 放到文字上
decision: 按下时文字取 tone 色，表面再叠 10% 的 tone 淡底；caution 的文字走 `--ui-caution-text`。浅色下 accent 3.57:1、caution 3.79:1 低于 4.5，深色下六个全部 6.3 以上；容忍这两档，因为按下态另有边框与 aria-pressed 承担信息

## E14  文字里嵌图标的垂直对齐
status: settled
edges: needs->E2
evidence: WordSwap 用 `vertical-align: bottom`，内容与文字同高时等于基线对齐，所以文字互换看不出问题；里面换成 1em 的图标时，盒高只有 1em 而行高是 1.4em，图标被压到行盒底部。先试过改成 `middle`，但 `middle` 对齐的是基线加半个 x-height，Geist 上会把整个盒下移约 1.2px 并撑高行盒，文字反而沉下去
decision: 回到 `vertical-align: bottom`，改成让每个格子都是`min-height: 1lh`的 flex 容器并居中，文字格子高度不变所以文字原位，图标格子从 1em 抬到 1lh 并被居中，两种内容在同一个行盒里就对齐了

## E15  hover 的描边不再一步跳到 fg
status: settled
edges: needs->E1
evidence: 四个按钮的 hover 都是把描边从 `--ui-line` 直接换到 `currentColor`（即 `--ui-fg`），从 12% 灰跳到近黑，维护者觉得太扎眼；而 focus 与 pressed 也需要一个更强的一档
decision: 描边阶梯改成 静止 `--ui-line`、hover `--ui-muted`、focus `--ui-fg`、展开或选中 `--ui-fg` 或该组件的 tone 色；hover 不再改描边到 fg；切换按钮的 hover 规则排除 `.is-on`，避免悬停盖掉按下态的 tone，改由按下态的 hover 把淡底从 10% 加深到 18% 作为反馈（bare 按下仍用 `--ui-wash`）

## E16  分段控件：改名、换底层、留按钮皮
status: settled
edges: needs->E1
evidence: ToggleGroup 原来是「一个带细线框的容器 + 2px 内距 + 选中项一条 2px accent 下划线 + `--ui-faint` 底色 + 6px 12px 内距 + 写死 14px」；和四个按钮的表面完全不是一套；更严重的是它渲染 `role="group"` 加 `aria-pressed`，对着「N 选 1」念出「一组开关」，名字、ARIA、目录归类三处都错；维护者指出 toggle 是开关，单选不是 toggle
decision: 改名 `SegmentedControl`，从 `toggle/` 挪到 `radio/`，底层从 reka 的 ToggleGroupRoot 换成 RadioGroupRoot，渲染 `role="radiogroup"` 与 `aria-checked`；去掉 `type="multiple"`，多选交给 Pick 与 Checkbox；皮保留按钮表面（`1px solid --ui-line`、`0.25em 0.75em`、`--ui-radius`、行高 1.4，选中 `--ui-fg` 描边加 `--ui-wash`，hover `--ui-muted`，选中项 hover 加到 10%），删掉 accent 下划线与写死字号

## E17  行内可交互文字的虚线例外
status: settled
edges: needs->E1
evidence: E1 规定虚线只表示占位与可编辑文字，而 `Toggle` 与 `Pick` 的 quiet 动作都把 hover 做成虚线转实线，等于拿线型当状态信号，和四个按钮刚删掉的做法冲突；但这两处是行内文字，没有框可以加粗、没有底色可以加深，只变颜色时 hover 几乎看不出来
decision: 开例外，且只开在行内无框的场景：hover 时虚线转实线并同时加深到 `--ui-fg`；带框控件的静止态不允许虚线，hover 也不允许用线型变化

## E18  组合框回到 Select 的值线，多选靠计数说明
status: settled
edges: needs->E6,needs->E16
evidence: Combobox 原来自己画一个 `1px solid --ui-line` 的框、`10px 12px` 内距、写死 14px、右侧两个 36px 方块按钮，和
Select 的一条下划线不是一套；多选还在字段下面另起一排带边框的 chip，同一个值说了两遍
decision: 字段改成和 Select 触发面同一条值线（无框、无圆角、15px、`--ui-line` → hover `--ui-line-strong` → focus `--
ui-accent`），清除叉与 chevron 落在这条线上且不再各占一个方块；去掉字段下方的 chip 行，多选时字段内以逗号分隔显示已选
标签，标签行右侧用 11px 等宽计数说明这一项可以多选

## E19  数字字段用细折角代替原生 spinner
status: settled
edges: needs->E2
evidence: 原生 spinner 在 focus 时才出现、样式不受控，和字段的细线语言不搭；但直接去掉它又看不出这是数字字段、可步进
decision: 隐藏原生 spinner，在字段末尾画两个 1px 细折角（和按钮的转角标记同一套画法），静止 `--ui-line-strong`、hover
`--ui-muted`、focus `--ui-fg`、到界 `--ui-line`；折角不进 Tab 顺序，键盘路径仍是原生上下方向键；新增 `disabled` 同时锁
住输入框与折角

## E20  字段共用一条值线，可输入字段的 placeholder 必须是动作
status: settled
edges: needs->E18
evidence: Combobox 与 Select 的触发面现在完全相同（同高度、同内距、同 chevron），代价是空态下鼠标用户分不出哪个能打字；唯一还剩下的区别是 placeholder 的措辞，写错了两者就撞脸
decision: 把所有字段的值线写成一条规则（无框、无圆角、15px、`--ui-line` → `--ui-line-strong` → `--ui-accent`，多行文本才用整框），并把「可输入字段的 placeholder 必须是祈使动作，不能是陈述」写成硬性要求，落在 `AGENTS.md` 的字段表面一节和两份 Combobox 文档里；不为区分再加第二套外观

## E21  日期字段两种形态合并进 DatePicker，删掉 DateInput
status: settled
edges: needs->E20
evidence: 库里原本 DateInput 是原生 `<input type="date">`，DatePicker 是日历弹层，两件回答同一个问题却各有一套表面和文档；维护者要求像 Select 那样用一个组件的 `native` 表达两种实现
decision: `DatePicker` 加 `native`，为 true 时在同一值线上渲染平台 `type="date"` 字段（min/max/name/form/disabled/readonly 变成平台属性，原生约束校验可用），为 false 时走日历弹层；删掉 `DateInput` 及其 demo 与四份文档，交叉引用与路线图改指 `DatePicker`；`DatePicker` 触发器同步换成字段值线（无框、15px、line→line-strong→accent，空态 placeholder 用 muted）

## E22  文件字段一个框：空态虚线、有文件收成实线
status: settled
edges: needs->E1,needs->E2
evidence: 原来原生 `::file-selector-button` 画了一个虚线按钮，下面又有一条下划线，两处在同时说「入口在这里」；选完文件后控件只回一句浏览器给的「No file chosen」，看不出文件是什么
decision: 改成一个大框：空时虚线（库里虚线表示拖放与占位），里面是 `chooseText` 动作和可选 `hint`；有文件后收成实线，每项一行——扩展名徽章（`core/files.ts` 的 `fileKind`，PDF/IMG/SHEET/CODE/ZIP/AUDIO/VIDEO/DATA/TEXT，未知短扩展名原样显示，更长的读作 FILE）、文件名、`fileSize` 给出的大小，右上角一个移除叉；原生 input 以零不透明度覆盖整框，点击、拖放、键盘都落在真正的控件上；新增必需属性 `chooseText`、`clearLabel` 和可选 `hint`、`multiple`

## E23  滑轨加填充段与数值读数
status: settled
edges: needs->E1
evidence: 原来只有一条 1px 灰线和 3×14px 的 accent 胶囊，看不出已走了多少，也读不到当前值；维护者要求「加一些交互细节和设计感」
decision: 滑块左侧那一段改成 `--ui-line-strong`（WebKit 用内联 `--ui-slider-filled` 百分比画渐变，Firefox 用 `::-moz-range-progress`），右侧留 `--ui-line`；胶囊悬停长到 18px、拖动中 22px，过渡 `var(--ui-dur)`；标签行右端加 11px 等宽数值读数，`aria-hidden`，因为原生 range 自己播报；禁用时胶囊转 `--ui-muted` 并整件降到 0.55

## E24  传送到 popper 面板的样式必须是定位元素，且不能写在 scoped 里
status: settled
edges: needs->E6
evidence: DatePicker 的箭头会转、面板却看不见。面板确实挂载了（日历 320×355，位置正确），但 computed z-index 是 `auto`，被文档站 `.l-shell`（`position: relative; z-index: 1`）盖住。两层原因：reka 的 PopperContent 把内容元素 `getComputedStyle(el).zIndex` 抄到外层 wrapper 上，静止元素算出来是 `auto`；而那层内容 div 是 reka 自己的模板画的，不带本组件的 scope 标记，所以写在 `<style scoped>` 里的 `position` 和 `z-index` 根本落不到它身上。用了 `as-child` 的 Select、Combobox、Menu 不受影响，浮动样式直接落在 `.ui-window` 上
decision: 不经 `as-child` 的 popper 内容类（`.ui-popover-content`、`.ui-tooltip-content`、`.ui-hover-card-content`、`.ui-date-picker-content`）的表面规则写在非 scoped 的 `<style>` 里，并显式带 `position: relative` 和 `z-index: 1001`，让 computed 值回到 1001 被抄到 wrapper 上；新加这类面板时同样要写

## E25  三个单选标记收成 Choice 的三种 flavor
status: settled
edges: needs->E16
evidence: Choice、ChoiceCircle、SegmentedControl 都是「从一排里选一个」，底层都是单选，标记分别是滑动横线、手绘椭圆、按钮框；维护者要求前两个合成一个并在 prop 上区分，第三个调一下样式也能收进来
decision: 收到 `Choice`，用 `flavor`：`rule`（默认，滑动的 accent 线）、`circle`（手绘圈）、`framed`（按钮表面，含横排与竖排）；删掉 `ChoiceCircle` 与 `SegmentedControl` 及其文档和导出；`name` 用隐藏 input 提交值，但它不是原生 radio，必填校验仍归 `RadioGroup`；`dir` 与 `loop` 没有带过来，方向键始终循环

## E26  Choice 只留线和圈，纵向时线挪到词的起始侧
status: settled
edges: needs->E25
evidence: 按钮框那一档和线和圈不是一个声音，维护者要求去掉 alignment，只留圈和下划线；纵向排列时下划线应该变成左划线；线和圈现在一个用 accent 一个用 `--ui-fg`，颜色不统一
decision: `Choice` 去掉 `framed`，只留 `rule` 与 `circle`；`orientation="vertical"` 时线从词的下方移到起始侧，滑动改为沿高度拉伸；新增 `color`，线和圈都读它，默认 `--ui-accent`

## E27  圈切换时旧圈淡出
status: settled
edges: needs->E26
evidence: 只有一颗 svg，改选时 `drawn` 加一触发重挂载，旧圈在同一帧消失，新圈重画，看起来是替换而不是移动；维护者要的是像选中的笔画一样退去，不是透明度渐隐
decision: 保留一颗正在画的圈，再加一颗停在上一个词位置的旧圈；改选时把旧位置抄进 `leaveBox`，旧圈用 `ui-choice-undraw` 0.8s 把 `stroke-dashoffset` 从 0 推到 1（基态 `stroke-dashoffset: 1`，减少动效时不出动画），新圈照旧用 `ui-choice-draw` 重画

## E28  AlertDialog 用 DialogFrame，遮罩与触发器样式收到一处
status: settled
edges: needs->E6
evidence: AlertDialog 自抄了一整套壳（content/title/description/body/footer/overlay/trigger）样式，造成：遮罩没有渐入（动画规则在 Dialog 的 scoped 里，AlertDialog 的遮罩带的是另一个 scope id）、壳改一次要改两处、标题尾距单独覆盖；维护者要求先用 DialogFrame 做掉再看效果
decision: `AlertDialog` 把 `AlertDialogContent` 设为 `as-child` 包住 `DialogFrame`，`render-close="false"`，按钮放 `#footer`，标题/说明交给 frame；`DialogFrame` 的 `closeLabel` 改为可选、`body` 改 `v-if="$slots.default"`、标题尾距只在渲染关闭叉时加 `ui-dialog-has-close`；遮罩与 `ui-overlay-trigger` 的规则挪到 `DialogFrame.vue` 的非 scoped `<style>`，Dialog 的 scoped 副本删除，两边遮罩都跑 `ui-dialog-dim-in/out`；`Drawer` 非 handle 分支把误传的 `:dismissible` 改成 `:render-close`，删掉 handle 上注释掉的死边框；确认按钮颜色暂留 accent，待维护者定

## E29  AlertDialog 确认按钮默认 danger，可设 tone="neutral"
status: settled
edges: needs->E28
evidence: 确认按钮原来用 `--ui-accent`（橙）。语义上橙是 accent 焦点/选中标记，读起来像 warning；而且 accent 浅色 3.57:1，14px 文字本来就过不了 AA。`--ui-danger` 4.88:1 且语义就是破坏性动作
decision: `AlertDialog` 加 `tone?: 'neutral' | 'danger'`，默认 `danger`；危险确认用 `--ui-danger` 描边加文字，hover 保持 danger，键盘 focus-visible 退回 `--ui-fg` 保证焦点可见，禁用回到普通按钮；`tone="neutral"` 完全不覆盖，走 `Button` 默认样式；demo 增加「Publish this draft?」这个非破坏性确认展示 neutral

## E30  带框动作控件悬停铺 `--ui-wash`
status: settled
edges: needs->E15
evidence: 四个带框按钮（Button、IconButton、ToggleButton、ToggleIconButton）悬停原来只把描边升到 `--ui-muted`、文字升到 `--ui-fg`，不铺底；而按下或选中的开关和无框的 `bare` 图标都有 `--ui-wash` 淡底。维护者在对比页（三种方案并排）比过后选了 Option A
decision: 四个带框按钮的悬停态（未按下、未禁用、非 success/error/pending）都加 `background: var(--ui-wash)`；按下或选中的 tone 淡底不变，按下态悬停仍加深到 18%；`Button` 与 `IconButton` 的 transition 加 `background-color`；AGENTS 的悬停段落补上这条规则；`bare` 保持原来只有 `--ui-wash` 的做法

## E31  模态遮罩两套主题都比 `--ui-bg` 暗
status: settled
edges: needs->E28
evidence: `.ui-dialog-overlay` 原来用 `color-mix(in srgb, var(--ui-bg) 75%, transparent)`，浅色下把页面洗向纸色显得变亮，深色下罩子和地面同色；面板也是 `--ui-bg` 且 `box-shadow: none`，边界只剩 1px 细线。维护者认为两套主题都该压暗，让面板成为唯一没被压过的表面
decision: 新增 `--ui-scrim` token，值 `light-dark(rgb(26 25 23 / 45%), rgb(0 0 0 / 65%))`；契约从 22 个变 23 个，`src/core/contract.ts`、`AGENTS.md` 变量表、`docs/content/*/docs/2.tokens.md` 同步并补上此前漏列的 `--ui-line-strong`；`.ui-dialog-overlay` 改读 `var(--ui-scrim)`；Dialog、AlertDialog、Drawer 共用这一处规则；语言文档记下遮罩规则

## E32  模态遮罩默认模糊，backdrop="dim" 可关掉
status: settled
edges: needs->E31
evidence: 遮罩原来只压暗；维护者问要加 prop 控制模糊还是直接全部模糊。在现有 `--ui-scrim` 上叠 `blur(8px)` 后两套主题下页面都变柔和，面板本身不糊（overlay 在 content 之下）。给 Dialog、AlertDialog、Drawer 加 `backdrop?: 'blur' | 'dim'`，默认 `blur`，既默认全模糊又留开关
decision: `.ui-dialog-overlay` 加 `backdrop-filter: blur(8px)`（带 `-webkit-` 前缀），`.is-dim` 置 `none`；`prefers-reduced-transparency: reduce` 下去掉模糊；Dialog、AlertDialog、Drawer 各加 `backdrop` prop 默认 `blur` 并绑定 `is-blur`/`is-dim` 类，Drawer 经 dialogProps 透传给 Dialog；Dialog demo 加一个 `backdrop="dim"` 的例子；文档和 AGENTS 记录

## E33  模态外壳边框改用 `--ui-line-strong`
status: settled
edges: needs->E32
evidence: 模态面板现在坐在压暗模糊的遮罩上，`.ui-dialog-content` 的 1px `--ui-line`（浅色 12%、深色 10%）几乎看不出边；面板 `box-shadow: none`，边界只能靠这条线。维护者认为需要稍微显眼一点的边框。同页实测 24% 与 45%（现有 `--ui-line-strong`）两档，45% 在深浅两色下都能立起边框，且不需要新增 token
decision: `.ui-dialog-content` 边框改读 `--ui-line-strong`；Drawer 左/底侧的内缘覆盖也改 `--ui-line-strong`（贴视口的三边仍为 0）；DialogFrame.md/zh、语言页 Elevation、AGENTS 遮罩段同步；页脚细线等内部线不变，仍是 `--ui-line`；不新增 token

## E34  浅色遮罩降到 35%，别让模态边框和遮罩同色
status: settled
edges: needs->E33
evidence: E33 把模态边框改成 `--ui-line-strong`（45% fg），但浅色 `--ui-scrim` 也是 45% 墨色，两者在纸色上混出的颜色完全相同（#92908c）。打开时遮罩从 0 淡入，边框先比没压暗的页面深、清楚可见，等遮罩停稳后和它同色，看起来像黑边框闪一下然后消失；深色下遮罩是 65% 黑、边框是 45% 亮墨，不冲突。实测把浅色遮罩降到 35% 后边框一直比遮罩深
decision: `--ui-scrim` 浅色值从 `rgb(26 25 23 / 45%)` 降到 `rgb(26 25 23 / 35%)`，深色保持 `rgb(0 0 0 / 65%)`；边框仍是 `--ui-line-strong` 不变；AGENTS 的遮罩段记下这个约束（浅色遮罩墨色要低于 45%）

## E35  模态关闭叉从 7px 放大到 14px
status: settled
edges: needs->E33
evidence: 关闭叉是 7px 的 1px 细线交叉，装在 28px 的点击区里，只占四分之一；维护者觉得偏小，想更大一些。同页试了 10px 和 14px，10px 几乎看不出差别，14px 正好是点击区的一半，明显但不挤。Alert、Banner、Toast、FileUpload 也各自复制了同一套 7px 叉，但 Alert 的点击区只有 20px，14px 会顶满，所以这次只动模态外壳
decision: `DialogFrame` 的 `.ui-overlay-cross` 从 7px 改到 14px，点击区仍是 28px、距边仍是 14px；DialogFrame.md/zh 的 7px 描述同步；Alert、Banner、Toast、FileUpload 的叉保持 7px，等各自审查时再定

## E36  其余关闭叉也收到 14px，点击区统一 28px
status: settled
edges: needs->E35
evidence: 维护者要求关闭叉保持一致。Alert、Banner、Toast、FileUpload 各自复制了同一套 7px 叉，点击区分别是 20px、28px、24px 和随内容伸缩；14px 的叉放进 20px 的 Alert 会顶满
decision: 四个叉都改成 14px，和 `DialogFrame` 同一把；Alert 点击区 20px、Toast 24px 都收到 28px，Banner 本来就是 28px，FileUpload 的清除按钮改成 28px 方块并把有文件时的尾距从 2.4em 加到 3em，给叉留出位置

## E37  浮层面板共用一档内边距
status: settled
edges: needs->E24
evidence: Tooltip、HoverCard、Popover、DatePicker 面板的皮一样（`--ui-bg`、1px `--ui-line` ring。`--ui-radius`、14px 正文），内距却分别是 6px 10px、16px、24px、12px，各写在自己的非 scoped 样式里。`FloatingWindow` 的 `panel` 档已经是这层皮，但把内距留给了组件，所以会散。维护者要求这里一致

decision: 四个面板改走 `as-child` 的 `FloatingWindow kind="panel"`；`panel` 内距写死为 `1em`（14px 字号下是 14px，落在 0.25em 网格上）；宽度和滚动仍由各组件的 class 决定；Popover 用 `--ui-panel-inline-end: calc(1em + 28px + 0.5em)` 给角落关闭叉让位，其余面板不覆盖

## E38  面板关闭叉跟模态用同一把
status: settled
edges: needs->E36, needs->E37
evidence: E36 之后 Popover 的关闭叉仍是 7px，点区已经是 28px。DatePicker 面板的关闭是一行文字，不是这把叉。字段上的清除叉（DatePicker 触发器、Combobox）仍是 7px，它们跟 5px 的折角并排在值线里，不是关闭按钮。维护者要求先把关闭控件同步

decision: Popover 的叉改成 14px，点区仍是 28px、距边仍是 14px；DatePicker 的文字关闭改成同一把叉，`closeLabel` 只做无障碍名称，叉放在日历下方而不是右上角，避开月份切换；字段清除叉保持 7px，不进这把关闭叉

## E39  浮层面板上下内距收到 0.5em
status: settled
edges: needs->E37
evidence: E37 把四边都写成 `1em`（14px 字号下 14px）。这一档没有对齐已审过的组件，是取四个面板原内距（6 / 12 / 16 / 24px）的中间值。维护者看 HoverCard 时认为上下偏大。一行字上下各空出将近一行。Tooltip 原来上下是 6px
decision: `panel` 的 `padding-block` 改成 `0.5em`（14px 字号下 7px，落在 0.25em 网格上，接近 Tooltip 原来的 6px），左右仍是 `1em`；Popover 的尾侧让位不变

## E40  DatePicker 浮窗改成日历本身
status: settled
edges: needs->E38, needs->E39
evidence: 维护者要求整个 DatePicker 浮窗重做。原来是 22rem 的文字面板里放一个最宽 20rem、日子最小 36px 的日历，再在底下挂一个关闭叉。日子悬停用 `--ui-faint`（规范禁止拿它当悬停底），选中是 `--ui-faint` 加 14px 的 `--ui-accent` 文字（accent 不允许当这个尺寸的文字）。周标是 11px 大写字距，和字段标签同一套
decision: 浮窗收缩到日历，均匀内距 `0.75em`，不再用文字面板的 `0.5em`/`1em`；日子和月份切换是 `2em` 圆，间距 `0.25em`；悬停 `--ui-wash`；今天是 1px `--ui-accent` 内环；选中是 `--ui-fg` 实底、`--ui-bg` 文字；拿掉面板里的关闭叉，选中、Escape 或点外面关闭；`closeLabel` 仍接收，不改调用方签名

## E41  值线上的折角绕自己的重心转
status: settled
edges: needs->E20
evidence: DatePicker 触发器上的 chevron 是 5px 盒子加右下两条边，`rotate(45deg)` 到 `rotate(225deg)` 绕的是盒子中心，墨却在右下角。展开时图形上下跳。它又在触发器的内容盒里居中，值线 padding 是上 6px 下 3px，所以比旁边按控制中线居中的清除叉低 1.5px。清除叉的线用 `top: 50%`，1px 笔画在中线下面。Select 把 `translateY(-50%)` 和旋转写在同一个 transform 里，展开时平移会跟着翻转

decision: DatePicker、Combobox、Select 的 chevron 改成两条 5px 线在 8px 盒子的中心相交，展开只把盒子转 180°，位移用 `top` 和 `margin`，不进 transform；DatePicker 的 chevron 改成相对触发器边框居中，跟清除叉同一条中线；两个清除叉的线改到 `top: calc(50% - 0.5px)`，笔画的中心落在盒子中心上

## E42  折角按外接盒居中，不按交点居中
status: settled
edges: needs->E41
evidence: E41 让两条臂从盒子中心画出去。臂的中心确实在中线上，但折角是一个向下的 V，它的外接盒中心在中线以下，看起来整只图标偏低，展开后的尖也偏高。维护者看收起和展开两态都认为仍不合理
decision: 盒子改成折角自己的外接盒，8px 宽、5px 高，两条 4.5px 的臂从顶边两端画到下边中点；居中这个盒子就是居中这只图标；展开仍把盒子转 180°，所以两态的外接盒重合

## E43  折角的尖要留在盒子里
status: settled
edges: needs->E42
evidence: 5px 高的盒子正好到两条臂的交点。1px 的笔画跨过这条边，交点处的墨被盒子裁掉，尖没了
decision: 盒子加到 6px 高，多出来的 1px 只装跨过底边的那一截笔画，居中改用 `margin-top: -3px`；臂的画法不变

## E44  折角改成一条折线
status: settled
edges: needs->E43
evidence: E42 用两条 4.5px 的条画臂。8px 宽、45° 下每条只覆盖 3.18px，两条加起来 6.36px，中间空着。E43 加高度治不了这个缝，尖仍然是断的
decision: DatePicker、Combobox、Select 的 chevron 改成一条 `M1.06.85 4 3.79 6.94.85` 的 1px 折线，尖是路径的交点；墨落在 8×5 盒子的中间，展开仍把盒子转 180°

## E45  值线上的叉和勾放大一档
status: settled
edges: needs->E44
evidence: 维护者认可折角的形状后，问叉和勾要不要更大。叉的盒子是 7px，点区也只有 7px；勾的盒子是 8×5，实际的墨大约 6×3，还乘了 0.6 透明度。旁边的字是 15px，值线大约 32px 高。14px 是角落关闭叉的尺寸，放在值线上会和字一样抢；10px 大约是字高的三分之二
decision: 清除叉的盒子收到 10px，勾按同一比例收到 11×7，路径改成 `M1.5 1.5 5.5 5.5 9.5 1.5`，透明度仍是 0.6；清除按钮 `align-self: stretch`，点区跟值线一样高；DatePicker 尾距 20px 收到 23px，Select 尾距 28px 收到 31px，给更大的勾留出原来的空隙；DatePicker、Combobox、Select 一起改

## E47  正文排版收成一条阶梯
status: settled
edges: needs->B3, needs->E2, needs->E8
evidence: 维护者要求先改再看。H6 用 `--ui-faint`，这是实心小面，11px 小字过不了对比度。`ProseCode` 圆角写了 3px，不在契约的三档里，内距 `0.1em 0.35em` 也不在 0.25em 网格上。H1 和 H2 用 `clamp` 跟视口，窄栏在宽屏上仍是 40px 和 32px。H4 是 15px，比 16px 正文还小。H5 和 H6 没有写行高，放进 Prose 就继承 1.7。块间距 `2.4`、`1.8`、`1.6`、`1.4`、`1.2`、`0.6`、`0.3` 都不在 0.25em 网格上。表格每格上边有线，表头上方多一条，最后一行下面没有。引用里的段落仍留着下边距

decision: 标题写死为 H1 36px、H2 28px、H3 20px、H4 16px，前两级 display、后两级正文，H4 与正文同大、靠字重 500 分开；H5 用 `--ui-fg`、H6 用 `--ui-muted`，都是 11px 大写 meta，行高写死 1.4；块间距收到 0.25em 网格（标题上边距 2.5 / 2 / 1.75 / 1.5em，下边距统一 0.5em，引用、图、代码、表格 1.5em，列表项 0.25em，缩进 1.25em）；列表和引用吃掉第一个和最后一个子块的外侧边距；表格线改到每行下方；`ProseCode` 圆角改读 `--ui-radius`，内距改成 `0.25em 0.5em`；`ProseStrong` 仍是 500，库里没有更重的字重

## E48  六级标题用同一套衬线
status: settled
edges: needs->E47
evidence: 维护者认为标题字体割裂，要求全部统一。E47 把 H1、H2 留在 display，H3、H4 回到正文，H5、H6 用 meta 并且强制大写。Instrument Serif 只收录了字重 400，H3、H4 的 500 会由浏览器合成粗体。审查页把 `/favicon.svg` 放进 `ProseImg`，这张图没有宽高，32 的 viewBox 被拉到整栏，米色底和页面同色，只剩一颗大红圆

decision: H1 到 H6 全部用 `--ui-font-display`、字重 400，字号不动（36 / 28 / 20 / 16 / 11 / 11）；H5 仍是 `--ui-fg`，H6 仍是 `--ui-muted`，去掉大写和字距；审查页的图换成自带 640×240 尺寸的占位块

## E49  标题不得小于正文
status: settled
edges: needs->E48
evidence: 维护者看到 H5 和 H6 是 11px，正文是 16px，标题比它引出的段落还小。H4 也是 16px，如果只把后两级抬到 16，三级就叠在一起

decision: 字号改成 H1 36、H2 28、H3 24、H4 20、H5 18、H6 16，每一级都比上一级小，没有一级小于 16px 正文；H6 和正文同大，靠 display 衬线分开；H5 仍是 `--ui-fg`，H6 仍是 `--ui-muted`

## E50  六级标题都比正文大
status: settled
edges: needs->E49
evidence: E49 把 H6 放在 16px，和正文同大。维护者要六级都比正文大。只抬 H6 会和 18px 的 H5 重叠

decision: 字号改成 H1 40、H2 32、H3 28、H4 24、H5 20、H6 18，每一级都比上一级小，最小的 H6 也比 16px 正文大一级；字体、字重、颜色不变

## E46  DatePicker 打开时把焦点送进日历
status: settled
edges: needs->E40
evidence: `focusCalendar` 声明后没有引用，`vue-tsc --noUnusedLocals` 报 TS6133。接面板改成 `as-child` 时，`PopoverContent` 上的 `@open-auto-focus="focusCalendar"` 被一起删了。文档仍写打开时焦点进入标了 `data-focused` 的那一天
decision: 把 `@open-auto-focus` 接回 `PopoverContent`，打开时取消默认焦点并在下一帧调用日历的 `focus`

## E51  标题同色，并用 mark 标出级数
status: settled
edges: needs->E50
evidence: 维护者要求六级标题不要浅色，颜色保持一致，并给标题加一个 prop，在前面显示 `#n`。H6 之前用 `--ui-muted`，H5 单独写了 `--ui-fg`

decision: 去掉 H5 和 H6 的字色，六级都继承正文墨；每级加 `mark`，默认 false，为 true 时在标题前显示 `#1` 到 `#6`，标注用 `--ui-muted`、不进无障碍名称；审查页打开这个标注

## E52  级数标注挂在栏外
status: settled
edges: needs->E51
evidence: E51 把标注放进标题的行内，标题文字被往右挤，离开了正文的左对齐线。维护者要标注在左侧超出这条线

decision: 标注改成绝对定位，挂在标题起始侧外面，距标题 `0.5em`；标题文字不再移动，仍和正文左对齐

## E53  级数标注小于标题
status: settled
edges: needs->E52
evidence: 标注挂在标题里，字号跟着标题走。H1 的 `#1` 是 40px，和标题一样大。维护者认为标注不该和标题正文一样大

decision: 标注改成 11px `--ui-font-meta`，六级一样大；外层盒子仍按标题的第一行高居中，里面的字不再吃标题的 `em`

## E55  引用用衬线
status: settled
edges: needs->E47
evidence: 维护者问引用改成 serif 是否合理。引用是另一段话，不是结构。正文是 `--ui-font-text`，标题已经全是 `--ui-font-display`。细线和弱化色已经让引用退后，换字体让它读成另一段声音

decision: `ProseBlockquote` 改用 `--ui-font-display`，细线、弱化色和边距不变

## E56  源码块用 lig 的纸色色盘着色
status: settled
edges: needs->E47
evidence: 维护者要代码高亮，颜色直接用 lig 的色盘。lig 自己的高亮是 `PaletteParsedCode`，它吃一份已经解析好的语法树，颜色来自 lig 的 token，点词还能打开检查器。这个库没有解析器，也没有那套色。lig 的文档代码块用的是这个库的 `CodeBlock`，着色仍由 Nuxt Content 提供。`--ui-*` 契约里没有语法色的位置

decision: 把 highlight.js 11.11.1 的 core 和九个语法放进 `src/vendor/highlight`，不进依赖；`highlight` 把源码切成 `CodeSpan`，颜色取 lig light-paper 和 dark-paper 的解析值，写成 `light-dark()`；`ProsePre` 加 `code` 和 `language`，有源码就着色，没有就照旧渲染插槽；`CodeBlock` 的 `spans` 不动，调用方仍可以传自己的色

## E54  按键要看得出是键帽
status: settled
edges: needs->E47
evidence: `ProseKbd` 是 `--ui-faint` 底加一条 `--ui-line`。这条线在浅色下只有 12%，贴在实心底上几乎看不见，所以它读成一块灰底，不是键。内距 `1px 5px` 也不在 0.25em 网格上。维护者说看不出来是键

decision: 边改成 `--ui-line-strong`，再用 `box-shadow: 0 1px 0` 在底边加 1px，做出键帽的正面，不用柔和投影；内距 `0.25em 0.5em`，字号 `0.75em`，行高写死为 1

## E57  prose 这一节只是一小部分
status: settled
edges: needs->B3
evidence: 维护者要在 prose 这一节写明，现在只放了很小一部分 prose 类组件，后续还会增加。概念页 `/components/prose` 只列每个组件的 demo，没有自己的介绍。`Prose` 是这一节的容器，它的页是读者进入这一节时读到的第一份说明

decision: 在 `Prose.md` 和 `Prose.zh.md` 写明这一节只有标题、段落、列表、引用、代码、表格和几个行内标记，后续还会增加；不新开概念页介绍，也不改任何组件的 designStatus
