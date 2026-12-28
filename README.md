# Steam Local Music & Presence

Steam 本地音乐与状态展示工具 · 0.1.0-rc.1 · Windows 本地审阅版

把自己拥有并有权使用的音乐放进已安装的 Steam 原声带槽位，用同一张表控制详情页和好友状态中的曲名、歌手。运行游戏前先释放音乐状态。工具本身不登录 Steam，不改可见性，不启动游戏，不发送好友消息。

**发布边界** 真正让好友看到 Rich Presence 需要独立的状态应用和它支持的接口。这里提供命令输出、互斥控制和适配器协议。未附带能直接广播的 Steam 服务，未验证 NekoTrak 当前版本接入。不要把测试日志当作好友可见证明。

## 1. 从本地文件到槽位

在独立可写目录解压，使用 Node.js 22+ 和 PowerShell。音频检查另需可信的 ffprobe，放在 PATH 或设置 FFPROBE 为其绝对路径。仅使用自己信任的配置、脚本、图片和音频，避免网络盘和链接目录。命令都从项目根目录运行。

~~~powershell
node toolkit.js check
node toolkit.js build
Copy-Item example.json local.json
~~~

编辑 local.json，UTF-8 数组中每项代表一张专辑。album 是原始页面标题，folder 是音乐根目录下的直接子目录名，name 是可选新专辑名。tracks 必须按原页面完整顺序列出。每行 label 是 Steam 原始行文字，file 是原槽位文件名，title 和可选 artist 填真实曲目信息。专辑和曲目都可填 cover，指向配置旁边的小型 PNG 或 JPEG 文件名，每张最多 1 MB。曲目封面显示在行首。先自行移除图片定位等隐私信息。

要替换的行增加 source，例如 `"source":"my-song.mp3"`，把本地文件放在 JSON 同目录。只写文件名。未填 source 的行只改显示，不复制。字段分开填，保留标题中的连字符。同名行按顺序区分，重复文件键或归一化专辑名会报错。以原文件实际扩展名为准，不要改后缀冒充转码。

~~~powershell
node toolkit.js check local.json
node toolkit.js prepare local.json
node toolkit.js plan local.json .\Music
~~~

prepare 可选，复制到全新的 prepared-* 目录用于检查文件名。plan 的最后一个参数是包含原专辑子目录的真实父目录，示例假定是 .\Music。先在副本练习。plan 对原件和新文件计算摘要，检查容器、首个音轨编码和时长。支持检查 MP3、WAV、FLAC、OGG、M4A，Steam 对具体格式的兼容性需另测。少于或等于 90 秒或不足原长一半会提示试听片段。先自行试听确认完整性。

**写入前完全退出 Steam 和状态应用**，保留独立备份和原配置，确认有足够空间，停止并发更新。以下命令仅由用户主动执行。

~~~powershell
node toolkit.js apply local.json .\Music --confirm
node toolkit.js build local.json
~~~

确认短曲也应替换才追加 --allow-short。先完成全部备份和校验，再逐文件临时复制、校验、改名。备份在 backup，已有备份拒绝新一轮写入。部分中断按第 4 节还原。不会修改源音频、库数据库、标签或原生时长，Steam 更新或文件验证可能覆盖替换。

## 2. 让库页面与映射一致

Steam 负责原声带播放和队列。Millennium 是独立的可选主题加载器。build 只生成 stage。退出客户端后，按自己的 Millennium 版本将 stage 整个复制为独立主题目录 SteamLocalMusicPresence，在主题管理中启用并允许可信主题脚本。不要覆盖原主题或同时加载旧标签脚本。更新时重新 build，检查后只更新此独立目录。关闭主题即可恢复原显示。仅覆盖已匹配的详情页，未改库网格、迷你播放器或辅助功能文本。

## 3. 让状态跟随音乐，游戏优先

先检查 `node toolkit.js queue local.json .\Queue`。Queue 指向同时存放 queueinfo.vdf 和 queue.m3u8 的目录。输出 selected 只表示选中，切勿直接拿它广播。配置同目录新建 presence.json，把占位进程换成实际启动器及游戏文件名。

~~~json
{"games":["ExampleLauncher.exe","ExampleGame.exe"],"cooldownMs":15000,"autoResume":false}
~~~

### A. 支持命令输出的状态应用，例如兼容此方式的 NekoTrak 版本

仅当应用明确支持运行外部命令并读取标准输出时使用。用 Windows .NET Framework 编译随附的音频峰值探针，放到 local.json 旁。只使用自己编译的可执行文件。

~~~powershell
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /out:SteamAudioProbe.exe SteamAudioProbe.cs
node toolkit.js pull local.json .\Queue
~~~

将上述 node 命令配置为应用的周期文本来源，使用完整路径，设置空输出清除、相同文本不刷新。先私下验证应用行为，不支持清除就先停用。输出示例为 ♫ 北 - A。仅采样默认设备 steam 进程音量，不采集声音。静音、其他 Steam 音效、切换设备或进程变化都会影响判断。pull 发现列出的游戏后锁定，必须手动 resume，不会主动关闭外部状态应用。

启动游戏前先预览，再请求正常关闭，参数指向用户自行安装的 NekoTrak 目录。

~~~powershell
.\before-game.ps1 -Config local.json -AppDirectory .\NekoTrak
.\before-game.ps1 -Config local.json -AppDirectory .\NekoTrak -ConfirmExit
~~~

第二条可存为启动前快捷命令。它写入暂停标记，只对路径匹配的窗口请求正常退出，再检查主程序、启动器和助手是否退出。托盘残留、进程不明或失败时请手动退出并再次检查。确认 Steam 已释放音乐应用状态再启动游戏。它不强杀、不替你启动游戏、不保证阻止第三方自启动。游戏结束后执行 `node toolkit.js resume local.json`，按需手动重开状态应用。

### B. 支持主动释放的适配器

与 A 二选一。需要自己信任且按 REVIEW.md 实现的 adapter.js，放在配置旁边。请勿在不可信配置目录运行。adapter-demo.js 只用于测试。

~~~powershell
node toolkit.js status local.json .\Queue
node toolkit.js watch local.json .\Queue
~~~

status 单次预览，不做持续互斥。watch 每 750 毫秒采样一次，另加外部调用耗时。切歌更新、暂停停止释放、断线后重连重算。游戏启动前在另一终端执行 `node toolkit.js hold local.json`，等 release acknowledged 并确认状态应用退出后才开游戏。超时表示未确认，必须手动退出。游戏结束后 resume 解除锁定。自动恢复只适用于游戏检测触发的锁定，手动 hold 始终需要 resume。默认不自动恢复。无法通过轮询消除启动瞬间的竞争，因此不要跳过启动前停用。不要同时运行多个状态来源。

## 4. 还原和审阅

~~~powershell
node toolkit.js restore local.json .\Music
node toolkit.js undo local.json .\Music --confirm
node toolkit.js rollback
~~~

restore 仅预览，undo 校验并还原原音频。保持配置、目录及槽位顺序不变。检测到外部修改会拒绝覆盖，请另存现状并逐项对照 backup/plan.json。成功后手动归档整个 backup 再开始新批次。rollback 只还原上一次不同的本地主题脚本，无历史则关闭主题。已部署副本需手动同步。测试、限制和授权见 [审阅说明](REVIEW.md)。不要公开生成目录、配置、日志、备份或个人封面。

### 自定义歌曲显示字段

只需编辑项目根目录的 format-music.js。pull 和 watch 共用这个函数，默认显示「♫ 曲名 - 歌手」。曲名 title、歌手 artist 来自 local.json 的对应曲目，专辑 album 取专辑别名 name，没填时使用原名。改歌曲资料请编辑 local.json，改排列方式只需替换函数里的 return 那一行。例如下面这行把歌手放在前面，并附上专辑名，缺失字段会自动跳过。

~~~js
  return [artist, title, album].filter(Boolean).join(' · ')
~~~

只显示曲名可以写成 `return title`。保存后重启 watch，pull 在下次调用时生效。只改自己信任的代码。此方法仅改变音乐内容行，无法修改 Steam 昵称、应用名、在线状态或隐私设置。应用支持的字数与显示方式以实际客户端为准。

## 交流与讨论

欢迎访问作者的个人社区 [NEKOMI](https://gg666dzt.cn/)，交流 Steam、音乐与其他兴趣话题。该站点独立于本项目，并非项目的官方文档、下载或技术支持平台；项目问题建议通过 GitHub Issues 反馈。
