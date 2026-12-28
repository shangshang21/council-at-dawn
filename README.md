# 凌晨决议 · Council at Dawn

**凌晨三点，三个小家伙在书桌上开会：买，还是不买。** 一个想买，一个不让，一个拿着笔。吵完还得过四道关，有一道没过，就是不买。

[打开作品页](https://shangshang21.github.io/council-at-dawn/) · [自己推行情](https://shangshang21.github.io/council-at-dawn/live.html?now=sim) · [直接看他们开会](https://shangshang21.github.io/council-at-dawn/live.html?replay=1) · [翻会议档案](https://shangshang21.github.io/council-at-dawn/archive.html) · [看持仓演出](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=demo) · [54 秒原作短片](frontend/docs/media/council-film.mp4)

[![没买。天亮了，散会。](frontend/docs/media/decision.jpg)](https://shangshang21.github.io/council-at-dawn/)

| 第三道关，一个大红叉 | 四道关写在同一页上 |
|---|---|
| ![红叉落地的一瞬间](frontend/docs/media/impact.jpg) | ![四道关](frontend/docs/media/writing.jpg) |

## 怎么做的

- 场景是 three.js 实时画的：墨线、网点、套色错位，纸真的会翻，字跟着笔尖一个一个出来。
- 本子上打的勾和叉也是笔画出来的。四道关共用一页，笔不离手往下走，只有没过的那一道会停一拍。
- 画面跟着事件记录走：前一页写完、笔放下，才进下一步。界面上说的是人话，引擎原来的代号留在记录里，对照表在 `frontend/source/src/council-words.js`。
- 声音由画面触发：笔碰到纸才有写字声，抬笔就停。来源见 [声音来源](SOUND-CREDITS.md)。
- 原作 54 秒短片为 1440×900、24 帧，由同一个网页逐帧渲染，声轨也是同一套声音引擎算的。
- 手机能看，也能只读文字；系统设了"减少动态效果"时，不晃镜头，不闪反白。

## 新增 · 历次会议与持仓演出

**翻本子。** [会议档案](https://shangshang21.github.io/council-at-dawn/archive.html) 收录 10 场虚构行情下的离线模拟讨论。可以按日期与关键词检索，翻页重看意见、最终裁决、四道关状态和事后反思；24/72 小时虚构回看单列，绝不提前提供给当时的判断。点击「观看该场 · 原桌面复演」即可看相应的贴纸表情和动作。角色是分析员 A、复核员 B、裁决员 C，不代表此网页调用三家真实模型。

**看情绪。** [持仓演出](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=demo) 复用原来的桌子、笔记本与贴纸角色。它只消费已经发生的合成事件，将委托等待、开仓确认、报价变化、部分/全部平仓与撤单逐段呈现；不同的角色有不同反应，而不是三个人同时换一张脸。

| 场景 | 演出重点 |
|---|---|
| [这一夜](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=demo) | 约 45 秒：大涨、大跌、报价断线、恢复、收工，合上电脑先睡五分钟 |
| [完整持仓](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=roundtrip) | 待成交、普通及较大浮盈/浮亏、持平、报价失效与恢复、部分与全部平仓 |
| [较大盈利](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=large_gain) | 最终较大已实现净盈利 |
| [普通亏损](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=modest_loss) | 最终普通已实现净亏损 |
| [较大亏损](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=large_loss) | 部分平仓亏损及最终较大已实现净亏损 |
| [持平结算](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=flat_close) | 平仓净盈亏为零 |
| [委托撤销](https://shangshang21.github.io/council-at-dawn/live.html?lifecycle=cancel) | 无成交，也没有持仓 |

四场重头戏（较大浮盈、较大浮亏、报价失效、散会）的镜头、灯和站位在 `frontend/source/src/lifecycle-stage.js`，都等本子写完那个数才开演，不参与任何判断。系统关了动效时直接给结果，不晃不闪。

事件投影器在 `frontend/source/src/lifecycle.js`：区分事件 ID、序号、时间、仓位和委托；重复、乱序或非法事件不会触发新演出。浮动值与累计已实现净额分别显示，只认结算事件，不把报价涨跌当成落袋收益。报价无效时显示未知；报价恢复不是盈利。普通和较大两档仅用于动画程度，**不是交易阈值、仓位建议或风控修改**。手机顶部简明展示数值，更多选择和记录保留在「更多」里。

## 自己推行情

[`live.html?now=sim`](https://shangshang21.github.io/council-at-dawn/live.html?now=sim) 里的行情是模拟的，推不推由你。

1. **拉一把**：3 分钟里动够 0.08%，三个小家伙就自己起来开会。也可以点「现在就开会」。
2. **他们现算**：涨得比平时一分钟的波动明显，才有人想买；按最近的波动估最坏亏多少，超过 4 就不行。
3. **第四关看的是当下**：笔写到那一行，才去读那一刻的价格。开会这会儿价钱跑远了，当场打叉。
4. **怎么收场**：过了也只记在本子上，不下单。

把地址里的 `now=sim` 换成 `now=1`，读的就是交易所（OKX）的公开报价，不用账号，网页直接连；连不上的地方会停在原地。这一项还是试验。

这里的三个角色是几条写死的规则，在 `frontend/source/web/council-now.js`，不是真的在问三家模型。持仓演出则是独立的事件回放，二者互不触发。

## 说明和可验证范围

**不是交易工具，也不构成投资建议。** 这是一部由测试事件驱动的漫画作品，不含真实三模型调用、交易账户、实盘或收益承诺。合成演出中的委托与成交只是假想记录，真实订单和成交始终为零。

- **`replay=1`**：原 Stage 7.2 校验核心的三种合成夹具记录（观察、风险拒绝、复核超时）。
- **`archive=01` 至 `archive=10` / `archive.html`**：虚构行情下的离线会议档案及事后反思。历史行情研究记录不随公开版分发。
- **`lifecycle=demo` 等六场**：本地合成持仓事件回放，金额与手数均虚构，不请求市场或外部模型服务。公开的只读输入契约不代表已经连接真实成交适配器。
- **`now=sim`**：人为生成的模拟行情与确定性规则。**`now=1`**（试验）才使用 OKX 公开、只读的报价与分钟 K 线；不读账户、不需要密钥，不下单。档案和持仓路由优先于报价模式。
- **公开网页**：静态页面；无交易后端，也不会调用模型服务。
- **本地演练**：隔离的精简 Python 程序实时运行同一套 Stage 7.2 会议判定核心、契约和四层校验的源码摘录；真实模型配置和执行器已移除。每次创建独立的空演示 SQLite，虚拟订单、成交均为零，余额为测试初值。该简化账本不等于原私有仓库完整运行环境。
- 起始项目中原专有许可证未改变；本展示版不能自动视为开源，第三方库/字体许可见 `frontend/THIRD_PARTY.md` 与 `frontend/licenses/`。

## 本地运行

需要 Python 3.12+。依赖只能在普通联网安装环节下载；程序运行时不请求外部数据或服务。

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python integration_server.py
```

打开 `http://127.0.0.1:4321/`。只监听本地回环地址，无真实订单接口，无密钥配置。

测试：`python -m pip install -r requirements-test.txt`，然后 `python -m pytest -q test_integration_server.py`。

## 静态预览

通过静态 HTTP 服务打开，不要直接以 file:// 访问：

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory frontend/docs
```

访问 `http://127.0.0.1:8080/`，或将上面的演出链接换成本地地址（例如 `http://127.0.0.1:8080/live.html?lifecycle=demo`）。非回环域名的普通模式默认走录制回放；显式 `now=1` 可以请求公开报价。

前端构建与测试：

```sh
cd frontend/source
npm ci
npm run build
node --test web/*.test.mjs
node web/archive-test.mjs
```

改了文案可用 `python3 tools/fonts.py 原字体目录` 重裁字体。测试验证事件顺序、合成档案与持仓状态投影；并不能代替真实 WebGL 运行和手机性能测试。另行制作的 63 秒持仓演出视频是原场景背景与原角色代码叠加合成，用于核对 20 幕数值和情绪，**不是网页 WebGL 实录**。

## 范围

保留原作视觉代码及原创合成画面、必要的协议/状态/数值计算、FakeProvider、确定性判定、最小账本、合成夹具和测试。省略所有旧 Git 历史、数据库、运营快照、账号 SID、绝对私人路径、任务调度、真实模型/交易适配与密钥流程。不是原研究仓的完整复制，不能用于实盘。

