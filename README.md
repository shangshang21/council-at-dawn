# 凌晨决议 · Council at Dawn

**凌晨三点，三个小家伙在书桌上开会：买，还是不买。** 一个想买，一个不让，一个拿着笔。吵完还得过四道关，有一道没过，就是不买。

[打开作品页](https://shangshang21.github.io/council-at-dawn/) · [直接看他们开会](https://shangshang21.github.io/council-at-dawn/live.html?replay=1) · [自己推行情](https://shangshang21.github.io/council-at-dawn/live.html?now=sim) · [54 秒短片，开声音看](frontend/docs/media/council-film.mp4)

[![没买。天亮了，散会。](frontend/docs/media/decision.jpg)](https://shangshang21.github.io/council-at-dawn/)

| 第三道关，一个大红叉 | 四道关写在同一页上 |
|---|---|
| ![红叉落地的一瞬间](frontend/docs/media/impact.jpg) | ![四道关](frontend/docs/media/writing.jpg) |

## 怎么做的

- 场景是 three.js 实时画的：墨线、网点、套色错位，纸真的会翻，字跟着笔尖一个一个出来。
- 本子上打的勾和叉也是笔画出来的。四道关共用一页，笔不离手往下走，只有没过的那一道会停一拍。
- 画面跟着事件记录走：前一页写完、笔放下，才进下一步。界面上说的是人话，引擎原来的代号留在记录里，对照表在 `frontend/source/src/council-words.js`。
- 声音由画面触发：笔碰到纸才有写字声，抬笔就停。来源见 [声音来源](SOUND-CREDITS.md)。
- 短片 1440×900、24 帧，由同一个网页逐帧渲染，声轨也是同一套声音引擎算的。
- 手机能看，也能只读文字；系统设了"减少动态效果"时，不晃镜头，不闪反白。

## 自己推行情

[`live.html?now=sim`](https://shangshang21.github.io/council-at-dawn/live.html?now=sim) 里的行情是模拟的，推不推由你。

1. **拉一把**：3 分钟里动够 0.08%，三个小家伙就自己起来开会。也可以点「现在就开会」。
2. **他们现算**：涨得比平时一分钟的波动明显，才有人想买；按最近的波动估最坏亏多少，超过 4 就不行。
3. **第四关看的是当下**：笔写到那一行，才去读那一刻的价格。开会这会儿价钱跑远了，当场打叉。
4. **怎么收场**：过了也只记在本子上，不下单。

把地址里的 `now=sim` 换成 `now=1`，读的就是交易所（OKX）的公开报价，不用账号，网页直接连；连不上的地方会停在原地。这一项还是试验。

这里的三个角色是几条写死的规则，在 `frontend/source/web/council-now.js`，不是真的在问三家模型。

## 说明和可验证范围

**不是交易工具，也不构成投资建议。** 页面里不重复这些话，都写在这里。这是一个离线漫画演示。由三种**合成测试夹具**驱动：观察、风险拒绝、复核超时。除 `now=1` 只读公开报价外，没有真实行情；也没有真实三模型调用、实盘、纸面执行器或收益承诺。角色形象只是漫画演绎。

- **公开网页**：只回放原 Stage 7.2 校验核心在离线夹具上的记录结果；没有 API 或后台运行。可在静态网页环境使用。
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

访问 `frontend/docs/index.html`（须通过静态 HTTP 服务，不要直接以 file:// 打开）。本地静态服务器示例：`python -m http.server 8080 --bind 127.0.0.1 --directory frontend/docs`，打开 `http://127.0.0.1:8080/?replay=1`。非回环域名固定使用记录回放，不会尝试调用任何交易或模型服务。

重新构建前端：`cd frontend/source && npm ci && npm run build`。改了文案要重裁字体：`python3 tools/fonts.py 原字体目录`。记录由本地验证生成，静态端只顺序展示记录，不模拟新的 AI 决策。

## 范围

保留原作视觉代码及原创合成画面、必要的协议/状态/数值计算、FakeProvider、确定性判定、最小账本、合成夹具和测试。省略所有旧 Git 历史、数据库、运营快照、账号 SID、绝对私人路径、任务调度、真实模型/交易适配与密钥流程。不是原研究仓的完整复制，不能用于实盘。

