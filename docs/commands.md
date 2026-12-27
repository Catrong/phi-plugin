# 指令开发与验证

所有启用的应用继承 `phiPluginBase`。新增指令时，在应用的 `rule` 中注册入口，并实现同名处理函数。构造应用实例时会验证处理函数是否存在。Yunzai 和 Koishi 共用这套规则，宿主仍负责消息匹配和原生权限校验。

## 一条指令如何执行

1. 平台按正则和优先级匹配消息。命令头在构造实例时读取，支持空头和正则分支。普通猜曲答案保留为消息监听。
2. 基类包装平台事件。每次调用都有独立的异步上下文，跨越 `await` 后仍能取回本次请求的事件。
3. 执行器检查管理员、私聊、封禁与功能禁用条件。固定条件写进规则。依赖操作内容的条件在确定分支后调用 `denyAccess`，例如按游戏类型检查禁用项。
4. 解析参数。建议在注册正则中使用命名捕获组，用 `this.commandArgs` 读取匹配字段。先校验参数，再访问存档或外部 API。
5. 读取所需数据。`ownSave` 返回同一次同步的存档、历史和增量。本人查询允许在 API 不可用时用本人凭据直连游戏服务。指定用户只能走 `publicSave`，拒绝或失败即终止。存档结构异常和用户数据写入失败必须抛出。
6. 独立计算业务结果。参见 `model/game/scoreCommand.js` 和 `model/game/filteredScores.js`。
7. 组装展示内容并等待 `sendMessage` 完成。参见 `model/render/limitedScoreView.js`。兼容接口 `send.getsave_result` 默认已发送失败提示，调用者收到 `false` 后直接结束。第三参数为 `false` 时由调用者处理缺失存档。
8. 执行器在成功和失败时释放写入保护，记录未捕获错误的指令名与调用栈。发送抛错时交给宿主处理，避免递归发送错误提示。不要将原始消息、令牌、认领链接或底层异常内容拼进错误回复。

## 注册字段

| 字段 | 用途 |
| --- | --- |
| `reg`、`fnc` | 匹配表达式和处理函数名 |
| `masterOnly` | 设为 `true` 使用统一管理员提示，也可传入该指令专用提示 |
| `privateOnly` | 仅私聊可用，值为拒绝提示 |
| `access.feature` | 既有功能名，由 `getBanGroup` 映射到群开关 |
| `access.denied` | 群禁用提示。用户封禁统一使用账户提示 |
| `writesUserData` | 对同一用户的标记写操作实行进程内互斥，并发请求提示稍后重试 |
| `confirm` | 确认处理函数名，继承入口权限并启用写入保护。通过 `setContext` 注册实际会话 |

## 消息处理结果

| 内部状态 | 宿主返回值 | 使用场景 |
| --- | --- | --- |
| `unmatched` | `false` | 仅当处理函数返回 `false`，且既未回复也未开启会话 |
| `handled` | `true` | 成功、拒绝、已说明的输入错误或完成处理 |
| `pending` | `true` | 已注册下一条消息的处理函数 |

处理函数可以继续沿用原有布尔返回值。发送成功后返回 `false` 也会视为已处理。Koishi 是否继续交给其他插件由宿主的阻断配置决定。

个人会话按平台、机器人、会话和用户隔离，选曲和标签分别管理状态。群游戏按平台、机器人和群隔离。确认操作要在首次异步修改前结束会话，取消、超时、重复确认均不得再次执行。进程内保护无法协调多个独立实例共享同一数据目录的写入。

## 帮助与菜单

在 `components/platform/koishiCommandNames.cjs` 登记公开名称、入口文本和分类。菜单和聊天注册共用公开名称。帮助条目用 `command` 绑定“应用文件名.处理函数名”。例如 `b19.lmtAcc` 的主命令来自菜单定义，参数说明来自 `resources/info/help.json` 的 `eg`。保留原始标题和示例供独立渲染工具读取。多别名示例、反馈链接等手写条目可不绑定。

## 消息与交互

按业务在 `model/message/` 维护文案。`Words` 只放拼接片段，`Messages` 提供静态消息或同步构造函数，`menus.js` 管理快捷操作。图片渲染、查询用户资料等异步工作放在调用方或 `model/render/`。原来的 `model/render/messages.js` 继续导出各领域消息及猜 RKS 的渲染入口。

有命名参数的指令可以通过 `this.commandContext(name, e)` 取得事件、正则匹配参数和绑定当前事件的 `reply`，参考 `apps/b19.js` 的 `lmtAcc`。并发指令各自保存回复上下文。需要判断发送结果时使用 `ctx.reply(parts, options)` 或 `dispatchMessage(e, parts, options)`。

| 状态 | 调用方处理 |
| --- | --- |
| `sent` | 读取 `ids` 或传递原始 `receipt` 给平台撤回接口 |
| `partial` | 部分已送达，检查 `failedParts` 和 `error`，避免整条重发。平台同时返回编号和错误但未指明失败部分时，`failedParts` 为空 |
| `skipped` | `disabled` 表示已关闭，`unsupported` 表示当前平台或会话不支持 |
| `failed` | 检查 `error`，终止依赖发送成功的操作 |

原 `sendMessage` 仍返回平台回执，平台抛出的异常会继续抛出。交互入口先等待 `sendPrompt` 成功，再保存选项、启动计时和调用 `setContext`。禁止记录含凭据的消息正文或整份平台回执。

消息内容用 `image`、`text`、`markdown`、`actions` 表达。旧字段 `button` 与 `actions` 只能选一个。`commandAction('session.bind', '扫码绑定', 'qrcode')` 会从指令表获取入口并拼接参数。别名在 `components/platform/commandAction.js` 按指令登记。指令头可留空，简单正则分支取第一个可直接输入的名称。

平台限制优先于调用参数，调用参数覆盖消息的 `options`，最后使用全局配置。`layout` 可选自动、合并或分条，分别写作 `auto`、`merged`、`separate`。不支持按钮时尝试 Markdown，不支持快捷操作且缺少正文时可使用 `fallback.text`。主动关闭快捷操作时只发普通正文和图片。

## 合并前检查

- 核对命令头、别名、菜单、用法和实际处理函数，确认普通聊天可以继续传递。
- 覆盖权限拒绝、参数上下界、缺失存档、目标用户不可用及发送失败。
- 对写指令验证并发和失败释放，对交互指令验证跨群、取消与超时。
- 在插件目录执行 `pnpm typecheck`、`node --test --test-force-exit tests/commandExecution.test.js tests/koishiCommandMenu.test.js tests/saveResult.test.js` 和 `pnpm test`。项目使用 TypeScript 检查 JavaScript，配置为不输出编译产物。
