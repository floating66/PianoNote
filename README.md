# PianoNote

本仓库用于代码管理和版本更新。线上应用统一部署在阿里云，GitHub Pages 已停用。请使用自己的服务器入口，私人地址和登录二维码不在仓库中。

可安装到主屏幕的钢琴练习网页。支持节拍器、识谱、音程、乐理、教材示例、个人曲库及每日记录。部分教材仅提供目录预览。

在 iPhone 上用 Safari 打开服务器网址，轻点分享，再选「添加到主屏幕」。首次请从新图标进入并联网登录，核对曲库和练习记录后再移除旧图标。

## 节奏练习

在「练习 → 节奏 → 节奏设置」选择难度、拍号、每题 2–4 小节和允许的节奏型。默认进阶、4/4、2 小节。设置仅重新编排未答的日练与加练。复习保留原题，旧版单小节也可复练。BPM 为每分钟主拍数，6/8 拍按附点四分音符计。
每组 5 题，先覆盖勾选的节奏型，再用最近 20 道节奏题的独立作答表现调整比例。可复习 1 道匹配设置的到期题。点击「开始打拍」预备一小节，按蓝色区域或弹任意琴键。一对一匹配每次起拍，绿色圆点表示准确，早、晚、漏和加号表示抢拍、拖拍、漏拍和多按。再次打同一题不改变第一次的记录。

## USB MIDI 跟练

电脑用数据线接钢琴的 USB Computer 接口，打开 HTTPS 站点，在「教材 → MIDI → 检测 USB 设备」允许访问。若有多个设备，选择琴的输入端口。试弹后点「完成」。跟练右上角也能打开连接面板。接琴时由电钢琴自身发声。每天的单音、短句识谱题也能用琴键答题。

- 等待模式按选定声部判音。双手同拍的音需一起按住，同音只按一次。错音标红，松开后可重弹。
- 节奏模式连接 MIDI 时先预备两拍，按谱面拍点判定抢拍、拖拍和漏音。判定容差随速度与相邻音符间隔缩放，范围 35–120 毫秒。错键按次计错，未弹到的目标音另计漏音，抢拍或拖拍的目标音只计一次。判定依据是跟练谱中的音高和起拍。
- 拔线时暂停节奏练习，重接同一台琴后可点「开始」继续。示范、连接面板试弹均不计分。登录后随练习记录同步正确率、错因和易错小节，本机保存输入端口偏好。

## 曲库

从主屏幕打开 PianoNote，进入「教材 → 我的曲库 → 扫码登录」，扫描电脑上保存的私人登录二维码。也可以点「从相册选择」读取二维码截图。二维码仅在设备本地识别，可重复登录，请勿分享或上传到仓库。

登录后，同一入口会记住这台设备。换设备、切换 Safari 与主屏幕入口、清除网站数据或断开此设备后，可能需要重新扫码。若本机与云端都有记录，请先核对要保留的版本。

点加号上传 PDF、JPG、PNG、WebP、MusicXML 或 MXL。每次最多 12 页、30 MB，可填页码如 1-3,5。照片按选取顺序处理。原件、识别结果和修改会保存在私人服务中。

打开曲目，先在「原谱与校对」里核对。音符用 MIDI 编号，四分音符为 480 个计时单位。谱面识别不保证准确，尤其是三连音、多声部和跨谱表记谱。有小节坐标的乐谱默认在原谱上跟随光标。可点按音符位置跳转，按原谱行内的小节线分行，或切换至练习谱。无坐标的图片可按页对照。示范与判音使用已识别或校对的音符，无法保证自动识别准确。

跟练可点选循环、等待、节奏、示范和左右手。点击 BPM，可直接输入速度、拖动滑块或长按 ±2。等待模式可单独打开节拍器，节奏与示范模式下节拍与播放同步。已识别曲目在联网打开曲库后缓存，原谱预览按页缓存。

## 记录

登录后打开应用、回到前台和重新联网时会检查云端。没有未上传的改动时自动恢复云端新版。练习中延后恢复，离线时本机保存，联网后重新同步。记录页显示同步状态和上次同步时间。未登录的记录只存在本机。

点记录页的同步状态可核对版本。两端均有改动时暂停上传，请先导出本机记录，核对后选择一个版本。选择云端会保留本机替换前的副本，选择本机会创建新的云端版本。可下载最近最多 30 个可用历史版本并手动导入。记录 JSON 包含练习统计、错题、曲目名称和进度，不含登录码和乐谱原件。

## 开发

网页使用原生 JavaScript、CSS、Web Audio、IndexedDB 和 Service Worker。更新静态资源时，须同时更新 sw.js 缓存版本。确认 main 分支提交后，通过本地 SSH 发布指定版本。提交代码不会自动部署。私有服务独立部署。公开代码不含私人服务器地址、凭据或个人曲谱。

扫码使用本地 [jsQR 1.4.0](https://github.com/cozmo/jsQR)，许可见 [Apache 2.0](jsQR-LICENSE.txt)。登录前仅接受已配置服务地址的二维码，更换服务器需同步更新 library.js 中的 serverHash（HTTPS 源地址、不带末尾斜杠的 SHA-256 摘要）。

## 钢琴音源

Yamaha C5 · [Salamander Grand Piano V3](https://github.com/sfzinstruments/SalamanderGrandPiano) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). [Original recordings](https://archive.org/details/SalamanderGrandPianoV3). Derived from the SFZ instrument remapped by kinwie, with tuning offsets by Markus Fiedler.

PianoNote selects eight velocity layers (3, 5, 7, 8, 9, 11, 13, 15), hammer releases and string resonances. The samples are level-balanced, trimmed, faded and encoded as 48 kHz stereo MP3. The three local ZIPs are stored without deflate. The keyboard loads the central dynamic first. Additional expression is cached on demand.
