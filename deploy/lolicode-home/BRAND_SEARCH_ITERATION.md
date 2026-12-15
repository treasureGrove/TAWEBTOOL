# LoliCode 官网搜索迭代

## 目标与当前基线

用户于 2026-10-27 授权持续改进官网的自然搜索曝光、官方品牌辨识与点击意愿。
优先品牌词：LoliCode、LoliCode 官网、LoliCode 下载、LoliCode AI 编程助手。
不要把同名 Gitee/SCUI、LOLCODE 或 OpenBullet 项目标成本站关联实体。

2026-10-27 已通过当前浏览器的现有登录状态访问 **Google Search Console**，
资源为 `https://lolicode.com/`。不需要索要用户密码，也没有导出会话或令牌。
效果页选择「28 天」「网页精确等于 https://lolicode.com/」「网络搜索」：
首页 3 次展示、0 次点击、CTR 0%、平均排名 3.3；图表实际数据日期为
2026-10-19 至 25，上次更新约 3.5 小时前。这是改动前报告，样本很小，不能推断改动效果。
查询表为空不等于没有展示；Google 可能不展示低量查询。
站点级未过滤报告为 4 次展示、0 次点击，不得与首页指标混用。

可从 `https://search.google.com/search-console` 选择该资源、效果、28 天，再按网页
筛选首页。后续运行若现有登录失效，应记录访问不可用，不复制认证材料或自动重建权限。
不要因未配置 API 就认定浏览器后台不可访问。基线截图和页面证据保存在
`tmp/lolicode-brand-search-20261027/gsc-homepage-before.{png,txt}`。

服务器日志另有聚合口径：2026-10-13 至 26，首页搜索来源 GET 200/304 请求 8 次
（Google 7、百度 1），过滤已知自动化 UA；不输出 IP、UA、完整 referrer 或搜索词。
这不是 Search Console 展示、CTR 或独立用户，不能与后台点击数对等。
10 月 16 日前根路径还是论坛，最早日志也从 13 日 00:03:54 才保留；比较应选可比窗口。

```powershell
python deploy/lolicode-home/measure-search-traffic.py --output tmp/search-traffic-YYYY-MM-DD.json
```

## 2026-10-27 已上线批次

批次 `20261027-brand-search-v1`。首屏 H1 加入 LoliCode，明确「官方网站」「AI 编程助手
与桌面 Agent」；统一 description 与 Open Graph 标题摘要，关联真实 Organization、
WebSite、WebPage、SoftwareApplication；补充无需 JS 的官方最新发布链接与页脚域名。
沿用原 title：`LoliCode 官网｜AI 编程助手与桌面 Agent · Windows 下载`。

产品 sitemap 的真实修改日期更新为 2026-10-27，robots 保留全部原规则并追加
`Sitemap: https://lolicode.com/sitemap-desktop.xml`。原社区 sitemap 仍保留。
Google Search Console 原有 desktop sitemap 已成功收录 1 个 URL，最近读取是 10 月 25 日；
本轮又于 10 月 27 日提交，界面确认「已成功提交站点地图」。提交不等于重新抓取已完成。
首页 URL 检查确认已收录、允许抓取/索引、Google 规范地址为本站根域；旧抓取时间为
2026-10-20 17:37:39（界面时间）。本轮点击请求编入索引后，Google 完成实际网址测试，
确认「已请求编入索引」「已将网址添加到优先抓取队列中」。没有重复提交。
回执截图为同证据目录 `gsc-sitemap-submitted.png` 与 `gsc-indexing-requested.png`。

只有 index.html、sitemap-desktop.xml、robots.txt 是新内容，25 份资源从当前线上逐字节
复制，避免发布工作区另有的下载脚本/动效改动。实际源码 `lolicode/index.html` 和
`lolicode/sitemap-desktop.xml` 定向同步了本轮修改，原有未提交工作保留，没有混合提交。
准备脚本 `prepare-brand-search.py` 从已捕获的线上 HTML 生成三文件 payload。

新站目录 `/var/www/lolicode-site/releases/20261027-brand-search-v1`。
私有恢复点 `/root/lolicode-20261027-brand-search-v1/`，含部署脚本、冻结清单及配置前后副本。
主 Nginx 配置 SHA256 仍为
`e401097065f05e3a4e9a6b180b33dec514966bd3526e5c68fa322c8fd27a5949`，
不要沿用旧文档中 relay/companion 加入前的主配置哈希。
当前首页 snippet SHA256：
`4a26ece2fa421f97f13f40da3e00973ab9510f2df89bad42c5f0e063613d71e7`。
manifest SHA256：`3b3ce89292c3014c2f82bd0c7300ae30a0c269c9e5d556a2007642a642337688`。

本轮使用静态首页专用部署流程的维护锁、私有配置备份、不可变目录与条件回退；
没有运行旧全站备份脚本或切换论坛维护开关。Nginx 检查后 reload；测试站先预览、
确认 noindex，再恢复原测试配置 SHA256
`23781dc75433dbff6011bd380dd53a4588f42df17b6466a44549d5fef8079485`。
生产的下载路由/清单/签名、favicon、CSP、论坛、API、relay/companion 及其他服务保留。

验证：现有 Node 网站测试 164/164 通过；部署回退/冲突离线检查 10 项通过；
预览与生产 25 份资源均通过真实 HTTP SHA256 校验；首页 HTML、结构化数据关联、
canonical、sitemap、robots、社区、API、Atom 与更新清单通过。桌面浏览器首屏与下载
版本加载正常，截图为 `tmp/lolicode-brand-search-20261027/production.png`。
本轮未声明手机浏览器实测。详细 JSON 为同目录 preview-proof/production-proof。

回退仅在本批次仍是当前配置、且没有后续并发更改时执行：

```sh
python3 /root/lolicode-20261027-brand-search-v1/deploy.py restore-production
```

新迭代必须重新采集当前基线和新批次，不可盲目重跑冻结脚本。

## 持续执行与下一轮

当前聊天定期跟进已启用，名称「迭代 LoliCode 官网搜索表现」，每周二、五 10:00，
Asia/Singapore。依赖本机文件和 SSH，电脑与桌面应用需保持运行。
只在有意义的改动、可靠指标变化、故障或必要用户操作时通知。
现有服务器每日 08:45 的 SEO 检查/变更提交继续运行，不另装重复任务。

新首页通过现有 CLI dry-run，但 10 月 27 日提交额度已经由早晨任务使用，
本轮不绕过限额；10 月 28 日 08:45 的既有任务可提交新 digest 到 IndexNow。
Google 通过本轮 Search Console sitemap/URL 检查流程处理，不使用不适用于普通页面的 Indexing API。
百度 API HTTPS 仍因主机名证书校验失败，保留严格 TLS，不能改 HTTP 或忽略校验。
相关故障不表示 IndexNow/Google sitemap 同时失败。

标题/摘要至少观察至 2026-11-10 后再评估效果；检查可以更频繁，避免无数据时反复改标题。
下一轮先检查 Google 重新抓取时间、展示词与首页 CTR；样本不足时继续收集。
工具站重复页 canonical 已在下面的第二轮统一；后续维护不能恢复为工具站自身地址。
有实证支持时完善上手说明或真实功能内容，不添加虚构评分、认证、用户数或不相关热词。

官方规则参考：
[Google 标题链接](https://developers.google.com/search/docs/appearance/title-link)、
[站点名称](https://developers.google.com/search/docs/appearance/site-names)、
[Organization](https://developers.google.com/search/docs/appearance/structured-data/organization)。

## 2026-10-27 第二轮：分开官网、社区与镜像

用户再次要求持续迭代。没有重改标题/摘要，也没有重复请求 Google 索引或安装重复定时任务。
Google 最近抓取时间仍显示 10 月 20 日 17:37:39，公开搜索结果仍有旧社区缓存；
本轮完成的是确定的技术问题修复，不能据此声称曝光、点击已经上涨。

### 工具站产品副本

工具站可用现有公钥别名 `ssh tools`；站目录为 `/www/wwwroot/tools.treasuregrove.art/lolicode`。
批次 `20261027-canonical-tools-v1` 只替换 live HTML 中 canonical 与 og:url 两个地址，
都指向 `https://lolicode.com/`，其他 HTML 字节不变；下载脚本、CSS、动效、版本清单及 sitemap
五项原字节已通过公网 SHA256 验证。当前 HTML SHA256：
`4ab1c229ab586ad09a1987aeb88c622db56977f14b89300c680b6fe19edea361`。
私有备份 `/root/lolicode-20261027-canonical-tools-v1/`；部署脚本
`deploy-canonical-tools.py` 支持 check/apply/restore，使用既有 `.publish-lock`，不重启服务。
10 项离线回退/并发行为检查通过，公网回执 `canonical-tools-20261027-proof.json`。

本地源页也已统一 canonical/og:url，构建器严格检查唯一正确地址，拒绝旧工具站/外域/重复标记。
修改涉及 `lolicode/index.html`、`scripts/build-lolicode-home.mjs` 与既有构建测试，
164 项网站测试通过。改前副本在 `tmp/lolicode-canonical-20261027/before-source/`。
工具站这批只部署两个 head 字段，未整页部署本地其他改动。

### 社区 /all

原 Flarum core 默认 `/all` 是站点首页，导致 `/all` 的 canonical 被写成根域软件官网。
通过现有 ResourceHub 的 `DiscussionSearchMeta` 回调，仅对路由名 index、路径严格 `/all`
设置独立 URL；分页由框架继续生成 `/all?page=2` 和 prev/next，其他路由保留。
当前共享 PHP SHA256：`45762654a68960e6a8d0849606d3d5410558844ba9d738433a666579b0c77057`。
源码及部署工具在另一个工作目录：
`D:/projectGithub/lolicode.com/resource-hub/src/Search/DiscussionSearchMeta.php` 与
`D:/projectGithub/lolicode.com/deploy/forum-canonical-20261027/`。

先通过现有 `lolicode-forum-backup.service` 完成备份，Result=success、ExecMainStatus=0；
新恢复点 `/var/backups/lolicode-forum/backup-20261027T125909Z-98984b75`，含代码归档、数据库
归档与 complete.json。没有用旧库覆盖线上新数据。
共享扩展有 81 个冻结文件；测试站先切到隔离副本验证，再恢复原 vendor 软链，
等 FPM realpath 缓存更新后才生产。生产持既有维护锁，只撤销自己创建且 token/inode/时间
均匹配的短时维护 flag；原公告、state/config 不变。只原子替换一个 PHP 文件，等待
OPcache 自动重验，不清整站缓存、不重启 FPM、不以 root 跑 Flarum CLI。
8 例真实 Flarum/PSR 类型回归、维护 flag 所有权检查以及实际 /all/分页/API/Atom/sitemap
验证通过；软件首页 SHA256 仍为 `5a371960...328d95`。私有配置/原代码恢复点为
`/root/lolicode-forum-canonical-20261027/`，有 production-proof.json 与条件回退脚本。
恢复守卫另已通过5项/81文件的并发行为验证：正常恢复及异常回退都在维护前、维护内核对完整
库存，后续其他扩展文件有变化时保留现场。私有 `deploy.executed.py` 保存实际执行版；
当前加固版 `deploy.py` SHA 为 `50cb9e710ffeb198bc7857e91dbaaf97e05b4d90265236acb6ab14fd771e6586`，
上传后已只读确认线上81文件库存一致、维护关闭。恢复时用加固版，不用已执行归档版。

### direct 性能镜像

镜像原是旧论坛列表，仍声明根域软件官网 canonical，而且允许搜索收录。
已部署 `20261027-mirror-noindex-v1`，direct HTTPS 响应添加
`X-Robots-Tag: noindex, nofollow`。为覆盖 Nginx 子 location 的 add_header 继承行为，
direct 使用独立的 `/etc/nginx/snippets/direct-noindex-flarum-20261027.conf`；
它完整保留原共享规则，仅给五类静态 location 额外补同一 noindex 头。
原共享 `/var/www/forum/.nginx.conf`、主域、维护规则、PHP/数据库均未修改。
direct.conf 当前 SHA256 `26689dd05e9eddc5519b72c4e70c5b34cde016bca52af91458e7b854830b8c17`，
专属 include SHA256 `fc2ec28b6657823843bc8264b109a4439fda7de755cd2e2be8967059beaba2fd`。

**后续共享 .nginx.conf 更新时必须同步重建镜像专属 include**，不能遗漏新的安全规则。
当前原共享 SHA 为 `2cccc136040476deed8aa9d00e26ccca4a3a02ab95e68943fb763d820a54187a`；
部署脚本每次 check/preview/apply/restore 都检查共享文件漂移，发现不一致就拒绝继续。
新批次要重新冻结当时配置，不能盲目重跑旧批次。

私有恢复点 `/root/lolicode-20261027-mirror-noindex-v1/`。预览使用私有完整 Nginx 配置
执行 `nginx -t`，不替换正式配置；初次发现 fastcgi_params 相对路径在私有目录解析，
已补上同字节冻结依赖并通过预检，再在 `nginx -t` 通过后 reload。10 项离线行为检查通过。
公网镜像首页、/all、API、sitemap、robots 和实际静态文件均有 noindex，主域正常可收录。
总回执为 `search-entries-20261027-proof.json`，18 项真实公网检查全部通过。

### 搜索后台与后续观察

现有浏览器同样可访问 Bing Webmaster Tools，无需新建授权。30 天站点级报告
（9 月 27 日至 10 月 26 日、All）为 31 次展示/3 次点击/9.68% CTR；另在3个月关键词报告
中，lolicode 为 8 展示/3 点击/37.50% CTR/均排2.87。这些是本轮之前的数据，不是首页增长。
页面明细没有首页；URL Inspection 却明确确认首页已收录、抓取/索引允许、上次抓取
Today at 16:37。20:54 的 Live URL 测试也确认可被索引；结构化数据 insights 加载失败，
不代表页面结构化数据已被 Bing 判无效。产品 sitemap 已存在、成功、发现1网址，最近抓取
10 月 24 日；没有重复提交。证据在 `tmp/lolicode-canonical-20261027/bing-*`。

百度后台没有现有登录会话，保持原 API TLS 故障记录，不索要/复制用户密码。
下一轮先核对 Google/Bing 新抓取、首页实际展现与品牌词落地页；保留至少14天标题观察期。
另可评估 Bing 仍有 /api 历史搜索记录的索引策略，先核实再改，不能把 robots 禁爬误当去索引。

## 2026-10-27 第三轮：图标与首页图片搜索

用户明确要求图标和首页图片也能被搜索发现。已部署静态批次
`20261027-image-search-v1`，目录 `/var/www/lolicode-site/releases/20261027-image-search-v1`。
只改首页 HTML 与产品 sitemap 两份文本，原28文件中的其余26份（含25份assets和robots）
保持字节一致，没有改图、换图标URL、发布新安装包或修改下载校验脚本。

现有48/192/512方形图标与/favicon.ico原已可公开抓取；192px首页rel=icon保持稳定。
Organization.logo通过`#app-icon`引用512px ImageObject，保持其作为品牌图标的身份；
新`#hero-image` ImageObject为实际720×768主图，WebPage.primaryImageOfPage和og:image
均指向该主图，带真实品牌描述和尺寸。SoftwareApplication新增三张真实界面截图URL。
主图img src仅去除旧查询参数，与元信息和sitemap使用同一稳定URL；原alt已含LoliCode，保留。
不对装饰图片硬塞关键词，不编造版权/许可、评分或价格。

新增`robots: index, follow, max-image-preview:large`；测试站与预览资源的HTTP noindex
仍具更严格效力。测试站robots正文保留原规则，并非必须Disallow全站；保护依靠既有noindex头。
图片sitemap在原主页url下增加6个image:image/image:loc，包含图标、主图、三张界面图和
演示封面；不使用已弃用image:title/caption/license。lastmod仍为实际日期2026-10-27。

当前首页SHA256 `09bc41b4cd2dab702a5b409296d972fe27b725856f999c9e71a10e6d087c872a`，
产品sitemap SHA256 `51c9a257e837da10628de4a7919c7c4d9b02a3f8cf3c09499eba00773b7a2e02`。
manifest SHA256 `a2ace7b2de4ddb48a7c48f9de0ab4463ab9fad50ae3ec87abdc85da9e87032ab`。
首页snippet仅切换4处静态目录，当前SHA256
`721a1db8dbc5be4d539ce237a23a8181981b0fcb2bf4032e3b04d1a63a952725`。
favicon固定alias、CSP、下载段、社区/镜像与维护规则字节保留，主配置SHA不变。

私有恢复点 `/root/lolicode-20261027-image-search-v1/`；回退前核对当前配置，再执行
`python3 /root/lolicode-20261027-image-search-v1/deploy.py restore-production`。
工具为prepare-image-search.py、deploy-image-search.py、verify-image-search.py。
新批次必须用当时基线；**旧brand-search/search-entries冻结验证器不是当前批次的健康检查**，
它们仍保留历史SHA。当前批次的验证命令为：

```powershell
python deploy/lolicode-home/verify-image-search.py lolicode.com
```

164项既有网站测试、构建、12项部署离线行为检查通过。预览及生产实际以Googlebot/
Googlebot-Image User-Agent取回HTML、6张图片、4个favicon链接（生产另含favicon.ico），
验证HTTP200、MIME、尺寸、SHA、robots允许、无noindex；预览反向验证noindex保护。
同时检查canonical、两份ImageObject关联、OG尺寸、图片sitemap命名空间及社区/API/feed/
原sitemap/更新清单。真实浏览器确认主图/图标和下载版本仍正常。测试站已恢复原配置。
现有每日SEO CLI dry-run通过（新digest127cce03...a6ac02），未绕过当天提交限额。

本轮因新增六张图片条目，已刷新现有同一个产品sitemap：Google界面确认已成功提交；
Bing通过既有条目的Re-submit后显示2026-10-27 Submitted/Processing。没有新建重复sitemap
或重复请求首页URL索引。接收/Processing不是图片已收录或搜索结果已展示。
回执、预览/生产HTTP证明与截图在 `tmp/lolicode-image-search-20261027/`，汇总回执
`image-search-20261027-proof.json`。

已保存Google Search Console「图片」「主页精确URL」「28天」独立基线：0展示、0点击；
图表实际数据仍为10月19至25。它不能与网络搜索3次展示混算，也不能据0展示推断未收录。
现有同一聊天自动化已补充图片与favicon的持续检查、图片报告与实际展示证据要求，
原周二/周五10:00、静默无变化策略不变。后续只有实际搜索展示证据才报告图片可见。

规则依据：[Google favicon](https://developers.google.com/search/docs/appearance/favicon-in-search)、
[图片发现与代表图](https://developers.google.com/search/docs/appearance/google-images)、
[图片sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps)。
Google明确说明符合favicon条件也不能保证展示；搜索系统处理需要时间，不能承诺即时收录。

## 2026-10-28：扩展搜索平台覆盖

用户要求尽量覆盖百度、Google、360、2345、搜狗等。公开 robots.txt 已列出
`https://lolicode.com/sitemap-desktop.xml` 和论坛索引 `https://lolicode.com/sitemap.xml`，
两者实测 HTTP 200、XML 可解析；后者指向 `/sitemap-0.xml`。
Google Search Console 的产品地图显示成功（上次读取 10 月 27 日，发现 1 个网页）；
本轮补交论坛索引，确认“已成功处理站点地图索引”，该时点详情发现网页数为 0，
后续应检查子地图和实际索引，不将处理成功等同网页收录。
Bing 既有产品地图显示 Success，本轮论坛索引提交成功并显示 Processing。
回执截图在 `tmp/lolicode-image-search-20261027/`，文件名含 `forum-sitemap`。

百度、360、搜狗和额外检查的神马站长平台当前浏览器均未登录，不能声称已提交。
搜狗官方说明 sitemap 权限采用邀请制，登录和站点验证之后还需检查实际权限。
2345 旧官方帮助页描述网址导航申请，未找到可验证的独立 sitemap 提交入口，
不能将网址导航申请冒充 sitemap 推送；其浏览器可使用不同搜索引擎。
10 月 28 日 08:45 既有自动任务的公开状态：IndexNow received、百度 failed、
Google sitemap_available_no_api；任务退出码 3。百度此前有 HTTPS 证书主机名不匹配
的记录，本轮未确认新根因，不绕过 TLS，不重复消耗当天配额。
已更新现有聊天自动化以跟踪这些平台的处理结果与权限缺口，不新建定时任务。

IndexNow 官方 FAQ 说明提交至一个参与端点后会共享给支持 IndexNow 的搜索引擎，
包括 Bing、Naver、Yandex 等；10 月 28 日已有首页 received 记录。
此处是首页 URL 更新通知，不是对各平台单独提交 sitemap 的证明，也不证明收录。
来源：https://www.indexnow.org/faq 。

用户于 10 月 28 日登录百度搜索资源平台；当前账号已有 `https://lolicode.com/` 站点。
普通收录的 sitemap 面板显示每日提交上限 0、余额 0、存量文件上限 0，输入和提交按钮
均被禁用，列表为空；快速抓取面板显示当前站点暂无权限。百度明确提示不要提交
索引型 sitemap，因此如将来开放权限，应提交产品地图与论坛子地图 `/sitemap-0.xml`，
而不是索引 `/sitemap.xml`，并先核实当时的平台规则和站点内容。尚未向百度提交 sitemap。

用户登录 360 站长平台并完成添加网站步骤；站点管理显示 `lolicode.com`，
但备案状态为“未检测到备案”，验证按钮禁用并提示“未检测到备案信息，无法验证”。
Sitemap 页仅提示添加网站，没有可提交的已验证站点。没有提交 360 地图；
备案状态必须由平台及用户的实际资质决定，不推测、不编造备案号。

搜狗：用户登录后新增 `https://lolicode.com`，先使用论坛备份服务成功备份，
将平台实际下载的验证文件放入测试站并检查返回字节一致，再使用论坛维护锁与
短时自有维护标志，以独占创建方式放入 `/var/www/forum/public/sogousiteverification.txt`。
首页、论坛、测试验证文件访问正常；平台已确认“已验证根目录 / 高级管理员”。
此文件应保留以维持验证，不能在部署或清理时删除。拥有者资质页要求 ICP 备案号、
备案截图、主办方等真实材料，本轮未提交。资源收录页面支持提交具体 URL，明确不接受
sitemap 文件，是否成功以平台回执为准；独立 sitemap 功能仍须核实实际权限。
用户完成验证码并提交首页与社区 `/all`，搜狗资源收录界面显示“成功提交”。
这是 URL 提交回执，不是 sitemap 提交或已收录的证明，勿重复提交相同链接。

神马：用户登录后添加了正确的 `lolicode.com`（软件类），下载官方验证文件；
论坛备份服务成功，测试站确认文件可访问且字节一致，持论坛维护锁短暂维护后
独占创建 `/var/www/forum/public/shenma-site-verification.txt`，公网 HTTPS 返回 200
且内容一致。神马验证仍提示失败；Nginx 日志显示其发起 HTTP 请求得到 301，
没有看到它继续请求 HTTPS，是可能原因，不能断言平台内部原因。暂未修改 HTTP
强制跳转策略，也未提交神马 sitemap。文件保留供后续验证。初次添加时平台输入框
把示例文字当作实际值，产生一条带示例文字的无权限错误站点记录；随后已正确添加，
错误记录未删除。不要当作真实站点或提交对象。

Yandex：用户登录并自行确认平台协议及验证；先用论坛备份服务完成备份，
测试站验证通过后，在论坛维护锁内短时维护并独占创建官方文件
`/var/www/forum/public/yandex_647ad0707426ff84.html`。正式 HTTPS 响应与下载文件一致，
平台账号显示 Owner，验证成功。站点地图工具当时显示 read-only，明确无法添加或
重新抓取文件；未向 Yandex 单独提交 sitemap。robots 已公开地图，现有 IndexNow
通知不等于 sitemap 提交或收录，后续平台恢复后核实并提交。截图为
`tmp/lolicode-image-search-20261027/yandex-sitemap-readonly-20261028.png`。
Naver 首页可打开，但本轮站长工具登录跳转在内置浏览器超时，尚未登录或提交地图。

用户随后要求每天自动处理提交和配额。已将本聊天现有 `lolicode` 自动化改为每天
10:00（Asia/Singapore），检查各平台权限、配额、地图处理状态和新内容；有可用权限时
按官方规则提交新增或实质更新内容，避免重复提交及绕过验证码、限额或 TLS 校验。
保留服务器原有每天 08:45 的检查与符合条件的首页推送，无新增重复服务器任务。
10 月 28 日该任务 IndexNow 为 received、百度 failed；百度当日 sitemap 配额为 0。
聊天自动化仍需本机及应用运行，不能将它误称为服务器常驻任务。

## 2026-10-28：AI 搜索发现基线

用户希望在按实际需求提问时，AI 搜索能够发现并引用官网。robots 通配规则允许公开首页；
用 OAI-SearchBot、ChatGPT-User、GPTBot、Googlebot、bingbot、PerplexityBot 的 UA
模拟请求首页均 HTTP 200、无 X-Robots-Tag noindex。仅证明当前请求和规则可访问，
不证明真实爬虫已经访问或 AI 已推荐。未改 GPTBot 的训练抓取政策。
首页已有可见文字说明 Windows 安装与便携版、模型渠道、项目读写与工具执行、预览、
本地记忆及规划中的功能，部分功能标题偏品牌表达。后续优先依据真实产品材料补充
针对用户需求的原创使用说明和限制，不虚构支持平台、费用、功能或第三方评价，
不为 AI 生成大量同质页面；保留现有标题/摘要观察窗口。

对 10 月 15–28 日现有 nginx 分站日志做不输出 IP、关键词或个人数据的聚合，仅统计首页
非机器人 GET 请求：能直接识别的 ChatGPT、Perplexity、Copilot 来源均为 0。日志覆盖
14 个日期、10 月 28 日为未结束的当日；来源可能因隐私、跳转或缺失 referrer 而漏计，
请求数不是唯一访客数，也不能由零推断无人通过 AI 查找或推荐。可用时在后台查看
Google 生成式 AI 效果与 Bing AI Performance；现有每天聊天自动化已纳入 AI 搜索核查。
依据 https://help.openai.com/en/articles/12627856 与
https://developers.google.com/search/docs/appearance/ai-features ，以及
https://developers.google.com/search/docs/fundamentals/ai-optimization-guide 。

用户进一步要求允许 DeepSeek、ZCode 等 AI/Agent 抓取。2026-10-28 复查 robots.txt
通配规则允许首页，仍限制管理、账号等路径；分别以 ClaudeBot、Claude-SearchBot、
Claude-User、OAI-SearchBot、ChatGPT-User、PerplexityBot、Googlebot、bingbot 以及仅作
测试字符串的 DeepSeekBot、ZCode 模拟访问首页均返回 200、无 X-Robots-Tag noindex。
模拟字符串不证明 DeepSeek 或 ZCode 官方采用该名称，也不证明真实服务访问或收录。
未找到可核实的 DeepSeek/ZCode 专用爬虫规则，通配规则已经覆盖其他用户代理，因此
不新增可能覆盖原禁止路径的独立组、不改生产配置或关闭安全防护。每日自动化已加入
AI/Agent 可访问性及官方标识核查。

## 2026-10-28：AI 编程需求首页内容

用户要求持续优化 AI 搜索相关需求。静态批次 `20261028-ai-discovery-v1` 仅改
首页功能区两处可见文字：明确打开已有项目、阅读代码、解释结构、定位问题、实现页面，
以及修改后预览并检查结果；内容均基于已有产品功能。保留标题、摘要、图标、结构化数据、
下载及其他资源；产品 sitemap lastmod 按实际变更更新为 2026-10-28。
首页 SHA256 `ef1d215658c17503d2b924f0347ba8eee041d83f80ef0fb91b951f84d11f9701`，
sitemap SHA256 `579a412b453a63d6476b3120d013d7476acb35ae26f14c421e46efdbda36ba02`，
manifest SHA256 `b9de636a5a6e853c7046b82e51f52d2ef880ae1487cce8b45720168a450ad794`。

冻结当时真实线上基线后部署：先在 test 上验证 HTML/XML 字节、noindex、社区/API/sitemap
和浏览器功能区视觉，恢复预览配置，再通过已有锁切换正式静态目录。12 项部署离线检查、
9 项首页构建/产品边界测试通过；正式首页及 sitemap 字节、OAI-SearchBot 模拟访问、
robots、社区、feed、资源、两个站长验证文件、1.0.3 下载跳转和手机入口通过。
预览配置已恢复，nginx/PHP-FPM active，维护关闭。新配置 snippet SHA256
`ea151531772e5472a826c7459056b2d54f21ee85c6fc4fa2e6249866f67e66ff`；保留后续新增的
1.0.3 下载路由与 companion 手机端配置。私有恢复点 `/root/lolicode-20261028-ai-discovery-v1/`，
按现有条件校验后用该目录 `deploy.py restore-production` 回退；冻结脚本在
`deploy/lolicode-home/deploy-ai-discovery.py`，旧批次校验器不能验证新首页哈希。
每日 SEO dry-run 检测到新 digest，今日额度已使用，交由下一次合规运行处理。
既有每日聊天自动化继续跟踪 AI 搜索和真实引流；新内容尚无可归因的效果数据，
不声称已经增加推荐、展示或点击。

### 同日 Google 品牌词核查

用户报告在 Google 搜索 `lolicode` 找不到官网；实看其当前第一屏结果，首页没有
`lolicode.com`，有 Gitee、GitHub 与其他同名项目。该观察仅适用于当时搜索环境，
不推断所有地点、设备或更后页的排名。Google Search Console 检查首页显示已编入索引，
规范网址为 `https://lolicode.com/`，2026-10-27 20:46:29 Googlebot 智能手机抓取成功，
已抓取 HTML 确有软件官网 title/description（并非能证明搜索结果已更新）。
10 月 28 日 13:50 实时测试显示可编入索引；由于当天 11:31 已上线首页新文字，
通过 Search Console 对该实质变更提交一次重新索引请求，界面确认加入优先抓取队列，
截图 `tmp/lolicode-ai-discovery-20261028/google-reindex-request.png`。不得重复请求，
等待重新抓取并核对品牌词表现；收录、抓取成功及排队均不保证搜索排名或结果显示。

### 2026-10-29 例行跟踪

Google Search Console 显示官网首页已索引，最近抓取为 10 月 28 日 13:53:15，
晚于当日 11:31 的文案更新；抓取成功、规范网址为官网。10 月 29 日在本次浏览器环境
搜索 `lolicode`，首页结果仍未看到官网，不能外推其他地区或后续页。没有再次请求索引。
Bing 显示 10 月 28 日提交的论坛 sitemap 索引现为 Success（原为 Processing）；
产品 sitemap 也显示 Success。Bing AI Performance 的三个月站点级图表显示 10 月 26 日
2 次 citations，但页面和查询明细均无数据、图表汇总的 Cited Pages 显示 0；因此只能
记录该平台报告的站点级指标，不可断言引用了首页或归因于 10 月 28 日的修改。
10 月 29 日 08:45 服务器任务 IndexNow 为 received，百度仍 failed，状态没有修复；
Yandex 地图工具仍为只读。官网、机器人规则、两份地图、图标、主图及站长验证文件
公网可访问，产品 sitemap 仍含 6 张图。首页、地图与上轮哈希一致；未修改站点内容或配置。

### 2026-10-30 例行跟踪

08:45 既有服务器任务已运行：IndexNow 对检测到变更的首页通知返回 received（HTTP 200），百度仍为 transport_failed，整体任务状态 submission_failed；没有绕过 TLS 或手动重发。首页 HTML 和产品 sitemap SHA 与 10 月 28 日批次一致；robots、论坛地图、图标及三个站长验证文件 HTTP 200，产品地图含 6 张图。模拟 Googlebot、bingbot、OAI-SearchBot 访问首页均为 200，仅表示模拟请求可访问。标题、摘要、canonical、图片结构化关联保持既有版本。

Google Search Console 首页精确 URL 的 28 天网络搜索报告为 3 次展示、0 次点击、0% CTR，图表数据到 10 月 27 日；图片搜索为 0 展示、0 点击，亦到 10 月 27 日。报告数据滞后，不能判断 10 月 28 日改动的效果或断言图片未收录。本轮生成式 AI 报告与其他平台后台检查因浏览器工具不可用未完成，不推断平台状态。

以 measure-search-traffic.py 统计 10 月 16–29 日首页搜索来源非已知机器人请求 13 次（Google 10、Bing 1、百度 2），其中 10 月 29 日 Google 2、Bing 1；日志起始日不完整，来源匹配有遗漏且可能误分类，属于请求计数，不等于独立访客、真实用户或搜索后台点击，也不能归因于近期优化。搜索聚合工具显示根域旧论坛缓存片段，抓取时间约三周前，此结果不能当作当前 Google 搜索排名。未改动生产或重复提交。

### 2026-10-31 例行跟踪

08:45 既有定时器正常触发，检测到版本摘要变化后向 IndexNow 通知首页得到 HTTP 200 received；百度仍 transport_failed，整体任务状态 submission_failed，延续已知失败，未手动重复推送或改变 TLS 验证。网页 HTML 与产品 sitemap 哈希仍与 10 月 28 日批次一致。标题、摘要、canonical、Organization.logo、WebPage.primaryImageOfPage、OG 主图和稳定图标路径仍在；robots 通配组允许公开首页并保留受限路径，产品地图含 6 张图片，官网、地图、图标、主图和搜狗/神马/Yandex 验证文件 HTTP 200。模拟 Googlebot、bingbot、OAI-SearchBot 首页请求均 200，不代表实际抓取。

measure-search-traffic.py 记录 10 月 17–30 日可识别搜索来源的首页请求 20 次（Google 15、Bing 1、百度 4），其中 10 月 30 日 7 次（Google 5、百度 2）；起始日日志部分缺失，来源识别不完整且可能误分类。这些是请求而非搜索点击、独立访客或优化效果，样本过小不作趋势结论。本轮已授权的搜索后台与 Yandex 平台无法通过现有工具访问，未取得新报告或提交状态；上一轮指标和阻塞不能当作今日确认。未修改生产配置或重复提交。

### 2026-11-01 例行跟踪

08:45 既有服务器任务运行，摘要未变化，IndexNow 正确显示 unchanged；百度继续 transport_failed，整体为 submission_failed，未重复提交或调整 TLS 验证。首页和产品 sitemap 哈希与 10 月 28 日批次一致，标题、描述、canonical、logo/主图结构化引用及 OG 图片保持；robots 通配开放公开首页并保留受限路径。产品图片地图仍有 6 张图，论坛 sitemap、主图、图标及三个站长验证文件 HTTP 200。模拟 Googlebot、bingbot 和 OAI-SearchBot 请求首页均 200，只证明模拟请求可访问。

measure-search-traffic.py 统计 10 月 18–31 日首页搜索来源请求 21 次（Google 14、Bing 1、百度 6），其中 10 月 31 日 Google 1、百度 2。日志起始日部分缺失、来源可能遗漏或误分类；请求数不等于点击或独立访客，不能据此推断优化效果。当前没有可用的已登录浏览器后台工具，Google/Bing 报告、品牌搜索页及其他平台权限本轮未核实，不能将历史状态当作今日结果。未改动生产或重复提交。

### 2026-11-02 例行跟踪

08:45 既有定时器运行，摘要未变化，IndexNow 显示 unchanged；百度仍 transport_failed，整体 submission_failed，延续已知故障，未手动重发或调整 TLS 验证。首页与产品 sitemap 哈希仍与 10 月 28 日批次相同。标题、描述、canonical、Organization.logo、WebPage.primaryImageOfPage、OG 图和稳定图标保持；robots 通配允许首页并保留账户等路径限制。论坛地图、产品地图、图标、主图和搜狗/神马/Yandex 验证文件均 HTTP 200，图片地图含 6 张图。模拟 Googlebot、bingbot、OAI-SearchBot 首页请求返回 200，只证明模拟请求可访问。

measure-search-traffic.py 记录 10 月 19 日至 11 月 1 日首页搜索来源请求 23 次（Google 15、Bing 1、百度 7），其中 11 月 1 日 Google 1、百度 1；日志起始日有缺失，来源可能遗漏或误分类。请求数不是搜索点击或独立访客，不足以判断优化效果。本轮无法访问先前已登录的搜索后台，未取得新的 Google/Bing 报告、品牌搜索页或平台权限状态，不将历史结果冒充今日数据。未改生产或重复提交。

### 2026-11-03 例行跟踪

08:45 既有定时器正常触发，摘要未变化，IndexNow 为 unchanged；百度依旧 transport_failed，整体为 submission_failed，未重复提交或绕过 TLS。首页与产品 sitemap 哈希保持 10 月 28 日批次，标题、描述、canonical、logo/主图结构化引用、OG 图及图标路径保持；robots 通配允许公开首页并保留受限路径。产品地图含 6 张图；首页、两份论坛地图、图标、主图与搜狗/神马/Yandex 验证文件均 HTTP 200。模拟 Googlebot、bingbot、OAI-SearchBot 首页请求均 200，不能证明真实抓取或收录。

measure-search-traffic.py 记录 10 月 20 日至 11 月 2 日首页可识别搜索来源请求 23 次（Google 15、Bing 1、百度 7），11 月 2 日为 0；起始日日志不完整，来源可能遗漏或误分类。请求数不等于点击或独立访客，不足以判断优化效果。本轮未能访问原已登录搜索后台，Google/Bing 报告、品牌搜索页和平台权限无新核实结果。未改生产配置或重复提交。

### 2026-11-04 例行跟踪

08:45 既有定时器触发，检测到版本摘要变化后首页 IndexNow 通知返回 HTTP 200 received，百度仍 transport_failed，整体 submission_failed；未手动重发或绕过 TLS。首页与产品 sitemap 哈希保持 10 月 28 日批次，标题、描述、canonical、logo/主图结构化引用、OG 图及图标路径保持；robots 通配允许公开首页并保留受限路径。产品地图含 6 张图；首页、论坛地图、图标、主图及搜狗/神马/Yandex 验证文件均 HTTP 200。模拟 Googlebot、bingbot、OAI-SearchBot 请求首页均 200，不能证明真实抓取或收录。

measure-search-traffic.py 记录 10 月 21 日至 11 月 3 日首页可识别搜索来源请求 26 次（Google 15、Bing 1、百度 10），其中 11 月 3 日百度 3 次；起始日日志不完整，来源可能遗漏或误分类。这是请求而非点击或独立访客，不足以判断优化效果。本轮未能访问先前已登录搜索后台，Google/Bing 报告、品牌搜索页和平台权限无新核实结果。未修改生产配置或重复提交。

### 2026-11-05 例行跟踪

08:45 既有定时器运行，摘要未变化，IndexNow 为 unchanged；百度仍 transport_failed，整体 submission_failed，未手动重发或绕过 TLS。首页与产品 sitemap 哈希保持 10 月 28 日批次，标题、描述、canonical、logo/主图结构化引用、OG 图及图标路径保持；robots 通配允许公开首页并保留受限路径。产品地图含 6 张图；首页、论坛地图、图标、主图及搜狗/神马/Yandex 验证文件均 HTTP 200。模拟 Googlebot、bingbot、OAI-SearchBot 请求首页均 200，不代表实际抓取或收录。

measure-search-traffic.py 记录 10 月 22 日至 11 月 4 日首页可识别搜索来源请求 25 次（Google 14、Bing 1、百度 10），其中 11 月 4 日为 0；起始日日志不完整，来源可能遗漏或误分类。请求数不是搜索点击或独立访客，不足以判断优化效果。本轮原已登录的应用内浏览器不可用，Google/Bing 报告、品牌搜索页和平台权限未能核实，不能把历史数据当今日状态。未修改生产配置或重复提交。

### 2026-11-06 例行跟踪

本轮 SSH 连接被本机 OpenSSH 拒绝：站点密钥继承了 CodexSandboxUsers 的读取权限，OpenSSH 将密钥判为权限过宽；因此无法读取服务器 08:45 任务状态或执行 measure-search-traffic.py，不能推断任务是否运行及百度、IndexNow 当日状态。没有修改密钥 ACL、认证设置或泄露密钥。站点 HTTPS 从本机 TCP 443 连接失败；外部搜索工具仅返回前一日缓存的首页，不能证明此刻站点对外可用或故障范围，实时首页、robots、地图和图片检查本轮未完成。先前已登录的搜索后台本轮也未核实。未进行生产变更或重复提交。

### 2026-11-06 故障恢复

用户追问后修复本机 SSH 私钥 ACL：对 lolicode_ed25519 禁止继承并移除 CodexSandboxUsers 读取权限，保留 admin、Administrators、SYSTEM 完全控制；SSH 已验证恢复，未更改密钥内容或目录权限。服务器证据显示 nginx 自 06:26:29 起停止：启动前配置测试报告无法解析下载代理上游 tools.treasuregrove.art；当时由什么具体机制导致 DNS 失败尚未确定。08:45 SEO 服务记录 home_transport_failed，百度本轮未提交，不能认为任务正常。

10:06 左右重新运行 nginx -t 已成功，启动 nginx 后服务 active；本机实际 HTTPS GET 首页、robots、产品/论坛地图、社区、图标和主图均 HTTP 200，首页和产品地图哈希未变。解析目前恢复；当前配置仍在启动时依赖上游域名解析，DNS 故障再次发生时有复发风险。未修改 Nginx 配置，未重跑每日推送。

## 2026-11-06：Nginx 启动 DNS 隔离与自动恢复

06:26 自动更新触发 nginx 与 systemd-resolved 几乎同时重启，nginx 配置静态解析 tools.treasuregrove.art 时本机 DNS 尚未就绪，配置检查失败，服务未自动恢复；日志支持此启动竞态，不能断言上游权威 DNS 故障。已恢复站点，并修复启动依赖：`/downloads/updates/latest.json` 的固定上游改用 location 内变量配合 `resolver 127.0.0.53 valid=30s ipv6=off`，按请求解析；`lolicode-download-transport.conf` 的固定 Host/SNI、TLS 证书校验、头部限制均保留。上游 DNS 或服务失败时该下载清单可能 502，但不再阻止 nginx 启动或其他页面服务。

隔离 nginx 实测使用无服务 DNS 地址 127.0.0.55：配置测试及启动成功，首页 200、更新清单 502；用正常 127.0.0.53 时新旧公网清单 HTTP 200，SHA256 均 `8ae55c758aaed8be042b05ca6bd4a1470ddb9ee9a49222b9cfed0c957a0d7be8`。注意 127.0.0.54 本机也是 systemd DNS proxy，不能作为 DNS 故障模拟地址。先执行 forum-backup.service 成功、取得维护锁、短时维护、条件比对线上实际基线后原子替换、nginx -t 和 reload；维护已关闭。旧配置与本轮新配置保存在 `/root/lolicode-nginx-dns-20261106/snippet.before` 和 `snippet.after`，上线后 snippet SHA256 `c73161464e37c9a575f196ab83e3292be7be4dc776081ebb0b2de9d79554286a`。回退前应拿锁比对当前文件仍等于本轮 after，避免覆盖后续变更。

额外增加 `/etc/systemd/system/nginx.service.d/availability-retry.conf`：失败自动每 30 秒重试，取消启动次数限额；未关闭更新或修改其他服务。通过独立临时 systemd 单元模拟连续失败再恢复，观察重试次数 2→3，状态从 activating 变 active；未故意停止生产 nginx 测试。发布后 nginx/PHP-FPM active、配置测试成功，公网首页、论坛、API、robots、地图、更新清单和图标返回 200，首页/产品地图未改；最后复查时本机曾出现间歇性 HTTPS 超时，随后多数请求成功，服务器自访首页与更新清单均 200，尚不能推断超时原因或全球可用性。该措施不保证对其他网络、证书或主机故障绝对可用。

### 2026-11-07 例行跟踪

- 生产仍为 `20261028-ai-discovery-v1`。首页、产品 sitemap 和生产 Nginx snippet 的 SHA256 与记录一致。Nginx 与 PHP-FPM 均 active，Nginx 自 11 月 6 日 10:06:44 持续 active，自动重启计数为 0，配置检查通过。首页、社区、API、Atom、下载清单、robots、产品地图和两份论坛地图均返回 200。官网的 GitHub 官方下载链接和发布仓库的官网回链可访问。观察窗口继续，未调整标题、摘要或首页内容。
- Google Search Console 图表显示 10 月 19 日至 11 月 4 日，官网精确首页网页（文本）搜索为 4 次展示、1 次点击、25% CTR，平均排名 4.3。相同首页及图表范围的图片搜索为 0 展示、0 点击，当前没有图片搜索展示证据。已登录浏览器实际搜索 `LoliCode 官网`，可见第一页未见官网，不能外推其他关键词、地区或设备。产品地图与论坛地图均为成功，最后读取分别为 11 月 1 日和 11 月 7 日。地图处理状态与页面收录单独记录。
- Google 生成式 AI 效果 Beta 报告在同一图表范围显示全站 4 次展示，页面明细中官网首页为 3 次。该报告只展示曝光指标，样本很小，无法判断推荐、引流或文案改动的效果。Bing AI Performance 三个月报告仍为站点级 2 次引用，这次页面明细可见两次均指向 `/resources`，可确认的是资源中心引用。Bing 网页搜索页面明细同期显示官网首页 3 次展示、1 次点击、33.33% CTR。Bing 产品地图与论坛地图仍为 Success，最后读取分别为 11 月 1 日和 10 月 30 日。
- 现有 08:45 任务正常触发，IndexNow 显示 `unchanged`，百度为 `transport_failed`，整次退出码 3。服务器无凭据 HTTPS 探测仍因 `data.zz.baidu.com` 证书主机名不匹配在 HTTP 前失败。百度、360、神马后台本次显示需登录，未取得新配额、备案或验证结果。神马验证文件 HTTPS 200，HTTP 仍 301 到 HTTPS。Yandex 后台地图仍只读。保留搜狗既有验证及链接提交回执，未重复提交。2345 官方公开说明仍指向历史网址导航申请流程，未发现独立地图入口。
- 首页标题、摘要、canonical、`Organization.logo`、`WebPage.primaryImageOfPage`、Open Graph 主图及稳定 favicon 地址均与现行批次一致，图片地图含 6 张图。模拟 Googlebot-Image 请求图标与主图均 200，模拟 Googlebot、bingbot、OAI-SearchBot 及测试字符串 DeepSeek、ZCode 请求首页均 200。robots 通配允许公开首页并保留账号与管理路径限制。这些检查只证明本次请求可访问。DeepSeek 已有官方 Search 与 Fetch 文档，ZCode 有官方浏览器及 WebFetch 说明，未从这些来源确认两者专用爬虫标识。参见 [DeepSeek Search & Fetch](https://api-docs.deepseek.com/guides/search/) 和 [ZCode 配置](https://zcode.z.ai/en/docs/configuration)。
- `measure-search-traffic.py` 统计 10 月 24 日至 11 月 6 日可识别搜索来源的首页请求 23 次（Google 11、Bing 2、百度 10）。11 月 5 日为 2 次，11 月 6 日为 0，包含前一日已知停机影响的观察期。起始日日志不完整。以同口径另聚合可识别的 ChatGPT、Perplexity、Copilot、Claude、Gemini、DeepSeek 与 ZCode 来源主机，均为 0 次。未输出搜索词、完整 referrer 或个人数据。请求口径存在来源缺失和误分类，不等于搜索后台点击、访客或 AI 归因。

### 2026-11-08 例行跟踪

生产仍为 `20261028-ai-discovery-v1`，首页与产品地图 SHA256 与现行批次相同，生产 Nginx snippet SHA256 仍为 `c73161464e37c9a575f196ab83e3292be7be4dc776081ebb0b2de9d79554286a`。Nginx 自 11 月 6 日 10:06:44 持续 active，自动重启计数为 0，PHP-FPM active，配置检查通过。首页、社区、API、Atom、下载清单、robots、三份地图、图标、六张地图图片及三个站长验证文件均 HTTP 200。标题、摘要、canonical、logo 与主图结构化引用、OG 主图及 favicon 路径维持现行版本。robots 通配允许公开首页并保留受限路径，模拟 Googlebot、bingbot、OAI-SearchBot 访问首页均 200。模拟请求仅验证可访问条件。

Search Console 的图表数据推进至 11 月 5 日，起始为 10 月 19 日。精确首页网页搜索仍为 4 展示、1 点击、25% CTR、均排 4.3，图片搜索仍为 0 展示、0 点击。生成式 AI Beta 报告全站 4 展示，其中首页 3，与上一轮相同。实际 Google 搜索 `LoliCode 官网` 的本次第一页仍未见官网。Google 产品地图最后读取更新至 11 月 8 日，论坛地图为 11 月 7 日，两者成功。Bing 三个月报告结束于 11 月 7 日，首页网页明细为 4 展示、1 点击、25% CTR、均排 5.50，较上一轮增加 1 展示。Bing AI 仍为 2 次引用，页面明细均指向 `/resources`。Bing 两份地图均 Success，最后读取均为 11 月 3 日。小样本没有形成可判断的增长或改动归因，图片仍缺实际展示证据。

既有 08:45 服务按时触发，摘要未变化，IndexNow 为 `unchanged`，百度为 `transport_failed`，整次退出码 3。无凭据 HTTPS 探测再次复现百度提交主机证书名称不匹配，保留严格 TLS 验证。百度站点管理页显示未登录，本轮没有新的配额证据。Yandex 地图仍为只读，添加按钮禁用。其他既有验证或权限阻塞未取得新的解锁证据。未重复提交地图、索引请求或搜狗链接，未修改标题、摘要和生产内容。

`measure-search-traffic.py` 统计 10 月 25 日至 11 月 7 日首页搜索来源请求 23 次（Google 12、Bing 2、百度 9），11 月 7 日 Google 1 次。结果保存在 `tmp/search-traffic-2026-11-08.json`。同日志口径的可识别 AI 来源主机请求仍为 0。起始日日志不完整，来源可能缺失或误分类，请求数与后台点击、访客及 AI 归因口径不同。本轮没有需要用户处理的新故障或有意义的指标变化。

### 2026-11-09 例行跟踪

Nginx 与 PHP-FPM active，Nginx 自 11 月 6 日 10:06:44 持续 active，自动重启计数 0，配置检查通过。首页与产品 sitemap 哈希保持 `20261028-ai-discovery-v1` 基线，生产 snippet 哈希保持 11 月 6 日 DNS 加固版本。首页、社区、API、Atom、下载清单、robots、三份地图、favicon、六张地图图片和三个站长验证文件均返回 200。标题、摘要、canonical、logo 与主图结构化引用、Open Graph 主图及稳定图标链接均保持现行版本。robots 通配开放公开首页并保留账户、管理等限制。模拟 Googlebot、bingbot、OAI-SearchBot 请求首页均 200，模拟 Googlebot-Image 请求图片均 200。上述访问检查不代表真实爬虫访问或网页、图片收录。

08:45 既有服务按时执行，产品版本 1.0.6、原生版本 4.1.6，摘要未变化，IndexNow 为 `unchanged`，百度继续 `transport_failed`，整体退出码 3。无凭据 HTTPS 探测仍在 HTTP 前报百度提交主机证书名称不匹配。维持严格 TLS 校验及现有任务，没有当天重试提交或安装重复定时器。

本轮应用内浏览器不可用，可用浏览器清单为空，未取得新的 Search Console 网页、图片、生成式 AI 报告或 Bing 报告，也无法核实平台权限及 Yandex 只读是否变化。上一轮指标仅为历史基线。公开搜索聚合结果仍展示根域的旧论坛缓存，结果注明上月抓取，不作为当前 Google 排名或当前首页内容证据。保留既有验证文件和提交回执，本轮没有重复提交。

`measure-search-traffic.py` 统计 10 月 26 日至 11 月 8 日首页可识别搜索来源请求 23 次（Google 12、Bing 2、百度 9），11 月 8 日为 0。汇总保存在 `tmp/search-traffic-2026-11-09.json`。同口径聚合的可识别 ChatGPT、Perplexity、Copilot、Claude、Gemini、DeepSeek、ZCode 来源请求仍均为 0。起始日日志部分缺失，来源识别可能遗漏或误分类，数据口径为请求，不能当作展示、点击、唯一访客或 AI 归因。继续标题与摘要观察窗口，未改动生产内容。

### 2026-11-10 例行跟踪

首页与产品 sitemap SHA256 保持 `20261028-ai-discovery-v1` 基线，生产 Nginx snippet 保持 11 月 6 日 DNS 加固后的 SHA256。Nginx 自 11 月 6 日 10:06:44 持续 active，自动重启计数 0，PHP-FPM active，配置检查通过。首页、社区、API、Atom、下载清单、robots、三份地图、稳定 favicon、六张地图图片和三个站长验证文件均 HTTP 200。标题、摘要、canonical、Organization.logo、WebPage.primaryImageOfPage、Open Graph 主图及图标路径保持；官网与公开 GitHub 下载仓库的双向链接可访问。首页 UTF-8 解码正常，没有替换字符，终端先前的中文输出显示问题不代表网页乱码。

robots 通配允许公开首页，继续保留账户、API 与管理路径限制。模拟 Googlebot、bingbot、OAI-SearchBot 请求首页均 200，模拟 Googlebot-Image 请求 favicon、应用图标和主图均 200。产品地图仍含 6 张图，lastmod 为 10 月 28 日。这只验证本次可访问性，不代表真实爬虫访问、图片收录或 AI 推荐，也未据此增添未经官方确认的 DeepSeek、ZCode 爬虫标识。

既有 08:45 服务按时执行，产品版本 1.0.6、原生版本 4.1.6，摘要未变化，IndexNow 为 `unchanged`，百度继续 `transport_failed`，整体退出码 3。定时器下一次为 11 月 11 日 08:45。无凭据 HTTPS 探测仍因 `data.zz.baidu.com` 证书名称不匹配在 HTTP 前失败，保持严格 TLS 校验，没有重复安装任务、重发未变化页面或填满配额。

本轮通过已授权的 Edge 会话读取 Search Console：选中三个月范围，图表覆盖 10 月 19 日至 11 月 7 日，页面明细的精确首页为 4 次展示、1 次点击（据此计算 CTR 25%），与此前相同；没有成功打开首页筛选后的排名指标，不把站点级平均排名当首页排名。Google 生成式 AI Beta 报告同范围为全站 4 次展示，首页 3 次，亦未变化。随后浏览器控制多次失败；本轮图片搜索、Google 地图处理状态、Bing 网页及 AI 报告、Bing 地图及其余平台配额和权限未能重新核实。Bing 地图入口跳至介绍页，但未取得可确认的账户状态，不将旧报告或历史阻塞当今日实测。

公开搜索聚合查询仍返回根域的上月旧论坛缓存，不能作为实时 Google 品牌词排名证据；本轮未取得 Google 搜索结果页的新观察。保留搜狗、神马、Yandex 验证文件及已有提交记录，Yandex 只读是否解除等后台状态留待控制恢复后核实，没有重复提交。标题与摘要虽已接近至少 14 天的观察门槛，但报告仍滞后、样本很小，尚不足以支持再次改写，保持现行内容。

`measure-search-traffic.py` 统计 10 月 27 日至 11 月 9 日首页可识别搜索来源请求 23 次（Google 12、Bing 2、百度 9），11 月 9 日为 0。汇总保存在 `tmp/search-traffic-2026-11-10.json`。同口径另聚合可识别的 ChatGPT、Perplexity、Copilot、Claude、Gemini、DeepSeek、ZCode 来源主机，均为 0 次。日志起点为 10 月 27 日 00:09:13，首日边界不完整；来源可能缺失或误分类，请求数不等于展示、点击、独立访客或 AI 归因。没有有意义的指标变化或需要用户处理的新故障，未修改生产内容或其他服务，保留现有未提交工作。

### 2026-11-11 例行跟踪与论坛地图修复

连续读取 `/sitemap-0.xml` 时，51 条地址没有增删，但有 17 个 `lastmod` 随请求时刻刷新：资源列表和筛选 11、用户页 2、标签详情和列表各 1、社区 `/all` 及订阅入口各 1。FoF Sitemap 的基础和静态资源以及 Resource Hub 筛选器使用 `Carbon::now()`，该时间不能当作真实更新或重新提交的依据。根据 [Google 站点地图说明](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)，修复为仅在有可靠日期时输出逐页 `lastmod`。测试站 23 个 URL 保留、6 个请求时间移除、17 个已有日期保留，预览文件和软链已恢复。

正式在论坛备份 `backup-20261111T020816Z-11fe733b` 成功后持维护锁发布，维护已关闭。51 条地址和其他 XML 字段不变，17 条不可靠日期省略，34 条已有日期保持；两次公网子地图响应字节相同。只修改 FoF 的 `Resource.php`、`StaticUrls.php` 与资源中心 `SearchLanding.php`，地图索引和实际资源/帖子日期保留，未重启服务、改数据库或重交地图。回执、精确备份及条件回退在 `/root/lolicode-forum-sitemap-lastmod-20261111/`。后续 FoF 更新后需要复查，不能盲用本轮冻结脚本。

产品首页与地图 SHA256 保持 `20261028-ai-discovery-v1`；标题、描述、canonical、主图、logo、OG 图、稳定 favicon 路径和 GitHub 发布仓库双向链接未变。Nginx/PHP-FPM active，Nginx 重启计数 0，DNS 加固 snippet 不变。官网、社区、资源、API、Atom、下载清单、robots、三份地图和三个站长验证文件返回 200；神马 HTTP 验证地址仍 301 到 HTTPS。robots 通配允许公开首页、限制管理和账户等路径。模拟 Googlebot、bingbot、OAI-SearchBot 首页与模拟 Googlebot-Image 的图标及六张地图图片请求均 200。上述检查不代表实际抓取、图片收录或 AI 推荐。[DeepSeek](https://api-docs.deepseek.com/guides/search/) 与 [ZCode](https://zcode.z.ai/en/docs/configuration) 的公开说明仍不能作为专用爬虫标识依据；保留通配规则。

既有 08:45 服务按时触发，版本摘要未变化，IndexNow `unchanged`，百度 `transport_failed`，退出码 3；下一次 11 月 12 日 08:45。无凭据 HTTPS 探测仍在 HTTP 前复现百度提交主机名称不匹配，未绕过证书或提交额度。产品地图 lastmod 仍为 10 月 28 日，论坛地图的请求时间修正不意味着新增页面，无额外 URL 推送。保留搜狗已提交的回执；百度、360、神马、搜狗和 Yandex 的后台权限本轮没有新核实。2345 官方仍只提供[旧网址导航申请说明](https://www.2345.com/help/submitweb.htm)，未从该页面找到独立地图提交入口。

通过现有授权会话读取 Search Console 网页报告，所选三个月范围内图表实际覆盖 10 月 19 日至 11 月 8 日。首页页面明细为 4 展示、1 点击，计算 CTR 25%，与上一轮相同。随后浏览器操作超时，未重新取得图片、AI、Google 地图处理或 Bing 报告，不以历史数值作当日结果。品牌词公开聚合查询出现近似名称结果，不能替代实时 Google 品牌词排名。样本不足以支持改写首页标题或摘要。

`measure-search-traffic.py` 统计 10 月 28 日至 11 月 10 日首页可识别搜索来源请求 22 次（Google 12、Bing 2、百度 8），11 月 10 日为 0。滚动窗口少了 10 月 27 日的一次百度请求，不是已证实的排名或流量下降。结果保存在 `tmp/search-traffic-2026-11-11.json`。同口径可识别的 ChatGPT、Perplexity、Copilot、Claude、Gemini、DeepSeek、ZCode 来源请求均为 0。首日日志从 00:04:22 开始，来源可能缺失或误分类，计数不等同于展示、点击、独立访客或 AI 归因。

## 2026-11-11 二次元 AI、角色聊天和编程搜索入口

用户希望「二次元 AI」等需求有可被搜索发现的内容，并扩大关键词覆盖。按 Windows 正式版 v1.0.6 源码、酒馆指南与发行回执核实功能后，上线三篇可直接阅读的官方指南。首页增加指南入口，移除「酒馆仍在规划」的旧说法。首页搜索标题、摘要和 canonical 沿用现行版本。Sitemap 列出四个规范地址并保留首页六张图的引用，另加两条与指南实际配图相符的引用。

- `/guides/anime-ai/` 解释看板娘、桌宠停靠、任务动态及用途。候选词包括二次元 AI、二次元 AI 助手、AI 桌宠、Windows 桌宠、电脑桌宠、桌面看板娘、AI 看板娘、桌面陪伴、二次元桌宠下载。
- `/guides/ai-roleplay/` 提供角色卡、世界书、首轮对话和本地模型要求。候选词包括 AI 聊天、AI 角色聊天、二次元 AI 聊天、AI 角色扮演、AI 酒馆、AI 陪伴、AI 角色卡、世界书、本地 AI 聊天、Windows 角色聊天软件。
- `/guides/windows-ai-coding/` 提供读项目、定位代码问题、制作并预览网页的例子。候选词包括 AI 编程助手、AI 编程工具、AI 写代码、AI 代码助手、Windows AI 编程助手、AI 读代码、AI 改代码、AI 做网页、桌面 Agent、用 DeepSeek 写代码。

这些词按产品相关性和搜索意图整理，当前没有可核验的百度指数或月搜索量。后续有权限时，按三个指南各自的地址查看展示、点击及收录，另观察品牌词和非品牌词。原 `measure-search-traffic.py` 的数据仍按首页请求统计。

正式批次 `20261111-search-guides-v1` 通过 165 项本地测试、15 个测试站 HTTP 检查和 17 个正式 HTTP 检查。浏览器验证桌宠指南排版与酒馆互链。测试站返回 noindex，已恢复原配置。三篇正式指南的 URL、canonical 和三条尾斜线跳转正确，十二次模拟搜索爬虫请求均 200。产品首页 SHA256 为 `7b690acc920cac1261cd2db1425afe26ab012e10dad6542535009188d8f9cef4`，产品地图 SHA256 为 `ccc505489d8a237b0dacd19a2f6037abbcc156c59509feff59e4fb3a5caca3d3`，生产片段 SHA256 为 `81e6e4cfffd8d99a43f54b7646e71835ee5ee5800dc691317cf44dd94aa1850e`。精确配置备份、清单和回执位于服务器 `/root/lolicode-20261111-search-guides-v1/`。

既有站点地图地址继续通过 robots 公开。本轮百度资源平台显示需登录，未取得新提交权限；现有任务 dry-run 识别内容变更，动作 `daily_limit`，退出码 0。未取得新指南的搜索引擎收录、展示或实际访问数据。

### 2026-11-12 例行跟踪

正式首页、地图和 Nginx 片段哈希与 `20261111-search-guides-v1` 一致。标题、摘要、canonical、主图、logo、OG 图和稳定图标地址均可核对，首页链接三篇指南，GitHub 发布仓库保有官网回链。官网、指南、社区、API、Atom、下载清单、robots、三份地图和三个站长验证文件均返回 200。产品地图为 4 个规范网址、8 条图片引用，论坛子地图为 51 条地址和 34 个更新时间。robots 通配允许公开页及图片，管理、账户及 API 路径仍受限。24 次模拟搜索爬虫请求均 200，实际抓取与收录仍以平台报告为准。

08:45 定时任务识别昨日发布的内容变化，IndexNow 对首页 URL 返回 `received`，本次任务的提交对象为首页。百度继续 `transport_failed`，服务退出码 3。无凭据 HTTPS 探测仍因百度提交主机证书名称不匹配而失败。下一次计划为 11 月 13 日 08:45，本轮无额外提交。

Google Search Console 显示两份已提交地图均为成功。论坛索引上次读取为 11 月 10 日，发现 51 个网页。产品地图上次读取为 11 月 8 日，发现 1 个网页，早于三篇指南发布。尝试填写更新后的地图地址时浏览器操作超时，未发出提交。本轮未取得新的 Google 网页、图片或生成式 AI 报告。Bing 地图入口跳转到公开介绍页并显示 Sign In，地图处理、网页指标和 AI Performance 暂无法核验。其他站长平台权限没有新证据。公开搜索聚合查询仍显示上月的论坛缓存片段，实时 Google 品牌词排名待核实。

`measure-search-traffic.py` 统计 10 月 29 日至 11 月 11 日首页搜索来源请求 22 次（Google 12、Bing 2、百度 8），11 月 11 日为 Google 1 次，详见 `tmp/search-traffic-2026-11-12.json`。同口径限定三篇指南地址，11 月 11 日可识别搜索来源请求为 0。首页可识别的七类 AI 来源请求合计 0。首日日志从 00:04:33 开始，来源识别存在遗漏和误分类，计数口径为请求。指南刚上线，继续等待处理和实际展示数据，本轮未改生产内容。


### 2026-11-13 运行更新

首页与产品地图 SHA256 仍为 `20261111-search-guides-v1` 基线。标题、摘要、canonical、Organization.logo、WebPage.primaryImageOfPage、Open Graph 图片和稳定 favicon 路径保持。首页内链三篇指南，GitHub 官方发布仓库回链官网。产品地图为 4 个规范地址、8 条图片引用（6 个不同图片地址）。论坛子地图 52 条地址、35 个可靠更新时间，新增 FSR 4 讨论，论坛教程已更新。robots 通配允许公开页和图片，保留管理、账号、API 等路径限制。首页、三篇指南、robots 和地图返回 200；用 Googlebot、bingbot、OAI-SearchBot 模拟请求首页与三篇指南，以及 Googlebot-Image 请求图标、主图和地图图片，均返回 200。此项验证仅反映请求可访问性。

Nginx、PHP-FPM active，`nginx -t` 通过。当前生产片段 SHA256 为 `1796ac5770ace316e1a54379c3c0f9bf9806d99b2963c79b4e2a8b4d34d5a5c2`。与搜索指南批次 `production.after` 比较，差异为稳定版更新清单代理及 v1.1.0/v1.1.1 官方 GitHub 下载跳转。以后上线以此后实际在线配置为准，保留发布通道。08:45 定时任务检测到 v1.1.1，IndexNow 接收首页更新（HTTP 200）；百度仍为 `transport_failed`，服务退出码 3。服务器无凭据 HTTPS 探测继续报主机名与证书不匹配，未重发、未跳过 TLS 校验。下一次定时为 11 月 14 日 08:45。

Google Search Console 确认官网首页已收录，选用规范地址 `https://lolicode.com/`，最近一次记录的抓取为 11 月 6 日 16:03:58，Googlebot 智能手机版。当前会话搜索「LoliCode 官网」时，第一页 10 个网页结果中未出现官网，仅作为一次结果观察。论坛地图已于 11 月 12 日读取，发现 52 页。产品地图旧读数为 11 月 8 日发现 1 页，早于三篇指南发布。本次在 Google 和 Bing 各提交一次 11 月 11 日实质更新后的 `/sitemap-desktop.xml`。Google 11 月 13 日处理成功，发现 4 个网页；Bing 11 月 13 日已接收并显示 Processing，旧读数仍为 11 月 5 日发现 1 页。Bing 论坛地图为 11 月 4 日读取成功、发现 50 页，未重复提交论坛地图。Google 网址检查显示此前不认识 Windows AI 编程指南，官方请求已将该指南加入优先抓取队列；待后续确认是否收录。Yandex 已授权站点地图面板仍为只读；搜狗历史提交不重发。360、神马、百度配额或平台权限没有可确认的新证据。2345 官方仍只找到网址导航申请说明。

Google 网页报告实际图表覆盖 10 月 19 日至 11 月 10 日。全站 8 次展示、1 次点击、CTR 12.5%；首页 4 次展示、1 次点击、据此计算 CTR 25%。图片搜索同期 0 次展示、0 次点击，尚无首页图标或主图实际搜索展示证据。生成式 AI 报告同期全站 4 次展示，其中首页 3 次，与历史基线一致。Bing 网页报告同日期覆盖首页 5 次展示、2 次点击、CTR 40%、平均排名 4.60。Bing AI Performance 图表覆盖 10 月 20 日至 11 月 10 日，10 月 26 日有 2 次引用，页面明细两次均为 `/resources`，与既有记录一致。报告未提供可确认的推荐流量或访客。

`measure-search-traffic.py` 统计 10 月 30 日至 11 月 12 日首页可识别搜索来源 19 次请求（Google 10、Bing 1、百度 8），11 月 12 日为 0。日志首日从 00:09:42 开始。三篇指南同口径的可识别搜索来源请求合计 0，首页识别到的七种 AI 来源请求合计 0。统计覆盖不完整，未采集搜索词或个人信息。继续观察新指南与品牌词，未改生产首页内容。


### 2026-11-14 运行更新

首页和产品地图 SHA256 仍匹配 `20261111-search-guides-v1`，线上 Nginx 配置与 11 月 13 日（含稳定版下载路由）一致，Nginx、PHP-FPM 均 active。标题、摘要、canonical、GitHub 官方发布仓库回链、三篇指南内链、Organization.logo、WebPage.primaryImageOfPage、Open Graph 图片及稳定 favicon 均核对。robots 通配允许公开页和图片，管理、账户和 API 路径仍受限。官网、三篇指南、三份地图、搜狗及 Yandex 验证文件均返回 200。产品地图含 4 个规范地址和 8 条图片引用（6 个不同图片地址）；论坛子地图由 52 变为 54 条地址，有 36 个更新时间。首页和指南模拟 Googlebot、bingbot、OAI-SearchBot 访问均为 200，模拟 Googlebot-Image 访问 favicon 和 6 个地图图片地址均为 200。此项是可访问性检查。DeepSeek、ZCode 官方资料仍未提供可核实的专用爬虫标识。

08:45 定时任务正常触发，版本 1.1.1 的摘要无变化，IndexNow 为 `unchanged`。百度仍为 `transport_failed`，服务退出码 3；无凭据 HTTPS 探测仍报证书主机名不匹配。百度公开文档仍指向 HTTP，未发现官方替代 HTTPS 地址，未改变安全提交条件。下一次定时为 11 月 15 日 08:45。Google 两份地图仍处理成功：产品地图最后读取 11 月 13 日、发现 4 页，论坛地图最后读取 11 月 12 日、发现 52 页。两数是地图发现数，Windows 编程指南的实际索引本轮未重查。Bing 本轮从 Edge 跳转至 Sign In；11 月 13 日产品地图 Processing 属于历史状态。本轮未核实 Bing 网页、AI 或地图处理数据，Yandex、360、搜狗、神马及百度账户配额也无新确认。2345 官方页面仍仅提供网址导航申请。未重复提交。

本次实际 Google 搜索「LoliCode 官网」第一页的 10 条网页结果中未见官网。Search Console 网页图表覆盖 10 月 19 日至 11 月 10 日，全站 8 次展示、1 次点击，CTR 12.5%；首页明细切换超时，本轮不重报首页旧数。生成式 AI 报告同期为全站 4 次展示、首页 3 次，与已记基线相同。图片筛选超时，本轮没有新的图片搜索展示或收录证据。

`measure-search-traffic.py` 统计 10 月 31 日至 11 月 13 日首页可识别搜索来源 13 次请求（Google 6、Bing 1、百度 6），其中 11 月 13 日为 Google 1 次。相对昨日滚动窗口移出 10 月 30 日的 7 次、加入 11 月 13 日的 1 次。首日日志从 00:00:30 起；同口径三篇指南可识别搜索来源合计 0，首页七种可识别 AI 来源合计 0。日志覆盖与来源识别有限，统计为请求。暂无证据支持改写标题、摘要或调整公开抓取规则。

### 2026-11-15 运行更新

首页与产品地图 SHA256 匹配 `20261111-search-guides-v1`，生产片段仍为 `1796ac5770ace316e1a54379c3c0f9bf9806d99b2963c79b4e2a8b4d34d5a5c2`。Nginx 与 PHP-FPM 均 active，Nginx 配置检查通过。核对标题、描述、UTF-8、canonical、三篇指南、GitHub 发布仓库双向链接、Organization.logo、WebPage.primaryImageOfPage、Open Graph 图片及稳定 favicon。产品地图为 4 个规范地址、8 条图片引用（6 个不同图片地址）；论坛子地图为 55 个地址、37 个可靠日期，新增加入 11 月 14 日的 3D 高斯泼溅文章。robots 通配允许公开页和图片，保留管理、账户及 API 等限制。Googlebot、bingbot、OAI-SearchBot 模拟访问官网及三篇指南全为 200，Googlebot-Image 模拟访问 favicon 和 6 张地图图片全为 200，均只验证请求可访问性。DeepSeek 和 ZCode 官方资料未提供可核实的专用爬虫标识。

现有 08:45 任务识别到 v1.1.2，IndexNow 返回 HTTP 200 并接收首页 1 个网址，下一次计划为 11 月 16 日 08:45。百度继续 `transport_failed`，服务退出码 3。服务器无凭据探测在 HTTP 前仍报百度提交主机证书名称不匹配，官方说明仍指向 HTTP，保留严格 TLS。Google 产品地图 11 月 13 日读取成功、发现 4 页；论坛地图 11 月 14 日读取成功、发现 55 页。Bing 入口要求登录，本轮未取得地图处理、网页或 AI Performance 新数据。神马入口显示登录表单，验证文件 HTTPS 200，HTTP 仍 301 到 HTTPS，后台验证状态未确认。Yandex 本次进入公开欢迎页，地图工具是否仍只读未确认。搜狗与 Yandex 的验证文件 HTTPS 200，保留搜狗既有提交。2345 官方页面仍仅提供网址导航申请说明。百度配额和 360 备案权限未获新确认。本轮没有额外提交。

Search Console 使用已授权的 `https://lolicode.com/` 网址前缀属性。三个月报告的实际图表覆盖 10 月 19 日至 11 月 12 日。网页搜索全站 8 次展现、1 次点击、CTR 12.5%，与上一轮相同；首页明细切换超时。图片搜索全站 0 次展现、0 次点击，仍无图标或主图展示证据。生成式 AI 同期全站 4 次展现，首页 3 次。现有 Edge 会话实际查询「LoliCode 官网」，第一页 10 条网页结果中仍未看到官网。该次观察用来帮助比较品牌可见性，不能代表其他地区或用户。Windows 指南实际收录本轮未核实；地图发现数按平台报告记录。

`measure-search-traffic.py` 汇总 11 月 1–14 日首页可识别搜索来源 15 次请求（Google 10、Bing 1、百度 4）。11 月 14 日为 Google 5 次，滚动窗口移出 10 月 31 日的 3 次。三篇指南可识别搜索来源合计 0，首页与三篇指南可识别的七种 AI 来源均为 0。首日日志从 00:00:35 起，来源识别覆盖有限，口径为请求。保存的汇总见 `tmp/search-traffic-2026-11-15.json` 和 `tmp/search-traffic-2026-11-15-guides-ai.json`。持续观察，今日结果没有支持改写标题或描述的新增证据。

### 2026-11-16 论坛地图索引更新时间修复

连续三次读取 `/sitemap.xml` 时，索引条目的 `lastmod` 都等于请求时刻，且三次子地图字节完全相同。按 [Sitemap 索引规范](https://www.sitemaps.org/protocol.html#index)，该字段可省略，存在时应记录子地图的实际修改时间。FoF 的内存模式现在不给按请求生成的分片提供日期，XML 写入器在收到空日期时省略字段。有可靠日期的条目继续写入。PHP CLI 用两个分片验证了空日期和已知日期；预览验证 24 条网址，比较时仅归一化了测试站已有的六条动态日期。预览原文件已恢复。

正式论坛备份 `backup-20261116T020712Z-bba03e67` 成功后持既有维护锁发布。正式索引连续读取一致，SHA256 为 `1c851a5a0a2f2e445b50812a60c570a11ddefe332b4fdf91d8e365156db72463`，子地图完全保留原字节及 56 条网址、38 个更新时间，其中新增 11 月 15 日的 Vulkan 文章。服务器外复核官网、社区、robots、三份地图和编程指南均为 200，Nginx、PHP-FPM active，维护已关闭。修改了 FoF 的 `Deploy/StoredSet.php`、`Sitemap/Sitemap.php`、`Deploy/Memory.php`；私有批次 `/root/lolicode-forum-sitemap-index-20261116/` 含源码快照和回执。从该目录用 `python3 deploy.py restore-production` 可在文件仍匹配本批次时回退。对应本机脚本为 `D:/projectGithub/lolicode.com/deploy/forum-sitemap-index-20261116/deploy.py`。Composer 重装或升级 FoF 后重新检查实际生效逻辑。

产品首页、产品地图和生产 Nginx 片段的 SHA256 延续昨日基线。核对了标题、描述、规范链接、首页到三篇指南的可阅读入口、GitHub 官方发布仓库回链、Organization.logo、WebPage.primaryImageOfPage、Open Graph 图片与稳定 favicon。产品地图含 4 个规范地址、8 条图片引用及 6 个不同图片地址。robots 通配开放公开页和图片，保留管理、账户、API 路径限制。19 次模拟爬虫请求均为 200，仅记录本次请求的可访问性。DeepSeek 和 ZCode 的公开文档未提供可核实的专用爬虫标识。

既有 08:45 任务已执行，v1.1.2 摘要无变化，IndexNow `unchanged`，上次成功回执为 11 月 15 日 HTTP 200。百度 `transport_failed`，服务退出码 3。无凭据严格 TLS 请求仍因证书主机名不匹配而失败。百度有文档列出同一主机的 HTTPS 入口，未发现可核实的替代主机。下一次为 11 月 17 日 08:45。Bing 入口仍要求登录。搜狗、神马、Yandex 验证文件 HTTPS 200，神马 HTTP 跳转至同一 HTTPS 验证文件。2345 官方仍只列网址导航申请。未获得新的百度地图配额、360 备案权限、搜狗提交状态、神马认证或 Yandex 地图恢复证据。本轮没有额外提交。

Search Console 网页报告覆盖 10 月 19 日至 11 月 13 日，全站 8 次展现、1 次点击、CTR 12.5%。浏览器控制中断，本轮没有取得新的图片、AI、地图处理状态或首页筛选数据。Bing 网页、地图、AI Performance 待授权会话可用时复核。公开搜索聚合仍返回根域旧论坛缓存，无法据此判断今天 Google 品牌词排名。

`measure-search-traffic.py` 汇总 11 月 2–15 日首页可识别搜索来源 15 次请求（Google 10、Bing 1、百度 4），与上一滚动窗口相同。11 月 15 日为 Google 和百度各 1 次。三篇指南可识别的搜索来源请求合计 0，首页和指南的七种可识别 AI 来源请求均为 0。首日日志从 00:01:30 起，统计口径为可识别请求。汇总见 `tmp/search-traffic-2026-11-16.json` 与 `tmp/search-traffic-2026-11-16-guides-ai.json`。
