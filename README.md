# 凌晨决议 · Council at Dawn

**一张夜桌，三个 Agent，一个按钮。** 把程序的会议过程变成一场有声音、有动作、可核验的交互漫画。

[**打开作品展示页**](https://shangshang21.github.io/council-at-dawn/) · [开始交互回放](https://shangshang21.github.io/council-at-dawn/live.html?replay=1) · [完整有声短片](frontend/docs/media/council-film.mp4)

[![凌晨决议·完整会议](frontend/docs/media/decision.jpg)](https://shangshang21.github.io/council-at-dawn/)

| 角色的讨论 | 笔尖与墨迹同步 |
|---|---|
| ![角色示意](frontend/docs/media/meeting.jpg) | ![笔记本书写](frontend/docs/media/writing.jpg) |

完整短片 69.67 秒，1280×800、24 FPS，1672 张独立 Metal 渲染帧。公开网页播放已运行的离线合成记录；本地演练则运行精简真实校验核心。两者不应混淆。

## 技术与表现

- Three.js/WebGL 原场景、角色轨迹避让、真实纸面翻折、逐字墨迹与笔尖时间轨迹。
- 由事件驱动导演机位与真实记录门控；前一页墨迹完成、笔归位后才进入下一阶段。
- Python/FastAPI 精简离线 Stage 7.2 判定、确定性四层校验和独立演示 SQLite；不含真实行情、密钥、执行器。
- 手机响应式布局、文字阅读、明确静帧降级，公开端同源静态回放，不调用模型或交易 API。
- 有声短片使用 [Earshot](https://github.com/shangshang21/earshot) MCP 的 CC0 打击乐录音与原创非音乐拟音。见 [声音来源](SOUND-CREDITS.md)。

## 可验证范围

离线漫画演示。由三种**合成测试夹具**驱动：观察、风险拒绝、复核超时。没有真实行情、真实三模型调用、实盘、纸面执行器或收益承诺。角色形象只是漫画演绎。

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

重新构建前端：`cd frontend/source && npm ci && npm run build`。记录由本地验证生成，静态端只顺序展示记录，不模拟新的 AI 决策。

## 范围

保留原作视觉代码及原创合成画面、必要的协议/状态/数值计算、FakeProvider、确定性判定、最小账本、合成夹具和测试。省略所有旧 Git 历史、数据库、运营快照、账号 SID、绝对私人路径、任务调度、真实模型/交易适配与密钥流程。不是原研究仓的完整复制，不能用于实盘。

