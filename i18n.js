// ============================================================================
// Open Climb 3D — Fluent Bilingual Localization Engine (日本語 / English)
// Handcrafted Japanese climbing gym terminology (完登 / 初登 / 一撃 / 課題 / ムーブ)
// with instant zero-reload DOM + state translation.
// ============================================================================

export const LANG_KEY = 'open_climb_lang_v12';

let currentLang = 'ja';

export function hasStoredLang() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'ja' || v === 'en';
  } catch (_) {
    return false;
  }
}

export function detectInitialLang() {
  try {
    const qp = new URLSearchParams(window.location.search).get('lang');
    if (qp === 'ja' || qp === 'en') return qp;
  } catch (_) {}
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ja' || saved === 'en') return saved;
  } catch (_) {}
  // Gym is based in Japan — default initial preview cleanly to Japanese
  return 'ja';
}

export function getLang() {
  return currentLang;
}

export function setLang(lang, { persist = true } = {}) {
  const valid = lang === 'en' ? 'en' : 'ja';
  currentLang = valid;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = valid;
    document.title = t('doc.title');
  }
  if (persist) {
    try { localStorage.setItem(LANG_KEY, valid); } catch (_) {}
  }
  return valid;
}

// ============================================================================
// TRANSLATION DICTIONARIES (App Store Flagship Japanese & Crisp English)
// ============================================================================
const DICT = {
  ja: {
    'doc.title': 'Open Climb — 3D ボルダリングマップ',

    // Stage & Loading
    'stage.aria': 'インタラクティブ・ボルダリングウォール',
    'stage.glAria': '3Dボルダリングジム。ドラッグで回転、ピンチで拡大縮小、課題作成時はホールドをタップして選択します。',
    'stage.flatAria': '展開2Dウォールマップ',
    'stream.loading': '壁を読み込み中',
    'stream.progress': '壁を読み込み中 {loaded}/{total}',

    // Top HUD
    'hud.reframeAria': '壁を画面に合わせる',
    'hud.reframeTitle': '画面に合わせる',
    'hud.profileAria': 'プロフィールと設定',
    'hud.profile': 'プロフィール',
    'hud.climbs': '課題一覧',
    'hud.wallViewAria': '壁の表示モード',
    'hud.shareAria': '課題を共有・QRコード',
    'hud.shareTitle': '共有 / QR',
    'hud.moreAria': 'その他の操作',
    'hud.moreTitle': 'その他',
    'hud.recenter': '課題を中央に表示',
    'hud.brightenWall': '壁全体を明るく表示',
    'hud.dimWall': '周囲の壁を暗くする',
    'hud.editHolds': 'ホールド・ムーブを編集',
    'hud.deleteClimb': '課題を削除',
    'hud.newClimb': '新しい課題',
    'hud.editClimb': '課題を編集',
    'hud.setterViewAria': '作成時の表示モード',
    'hud.setterWallAria': '作成中に壁を切り替え',
    'hud.setterHint': '上のバーから壁を選び、ホールドをタップして選択',
    'hud.zoomOutAria': '2Dウォールを縮小',
    'hud.zoomInAria': '2Dウォールを拡大',

    // Spatial Launch Dock & Tray
    'spatial.navAria': '壁と課題のナビゲーション',
    'spatial.selectWallAria': '壁を選択',
    'spatial.allClimbs': 'すべての課題',
    'spatial.wallClimbs': '{wall}の課題',
    'spatial.setOrbAria': '新しい課題を作成',
    'spatial.setOrbTitle': '課題を作成',
    'tray.asideAria': 'ボルダリング課題一覧',
    'tray.grabAria': 'ドラッグして課題トレイを開閉',
    'tray.filterWallAria': '壁で課題を絞り込む',

    // Browse Catalog
    'browse.categoriesAria': '課題カテゴリ',
    'browse.custom': 'カスタム',
    'browse.gymTape': 'テープ課題',
    'browse.sortAria': '課題の並び順を変更',
    'browse.sortTitle': '並び替え',
    'browse.sort.grade': 'グレード',
    'browse.sort.newest': '新着',
    'browse.sort.popular': '人気',
    'browse.setBtn': '作成',
    'browse.filteredTo': '{wall}で絞り込み中',
    'browse.allWalls': 'すべての壁',
    'browse.filterCustomAria': 'カスタム課題をグレードで絞り込む',
    'browse.filterGymAria': 'テープ課題をグレードで絞り込む',
    'browse.listCustomAria': 'カスタム課題一覧',
    'browse.listGymAria': 'テープ課題一覧',
    'browse.filterAny': 'すべて',
    'browse.filterUnsent': '未完登',
    'browse.emptyWall': '{wall}に該当する{cat}はありません。',
    'browse.emptyFilter': '条件に一致する{cat}がありません。',
    'browse.catCustom': 'カスタム課題',
    'browse.catGym': 'テープ課題',
    'browse.showAllWalls': 'すべての壁を表示',
    'browse.resetFilters': '絞り込みを解除',
    'browse.faOpen': '★ 初登 募集中',

    // Climb View (Mobile + Desktop)
    'climb.controlsAria': '課題の操作',
    'climb.prevAria': '前の課題',
    'climb.nextAria': '次の課題',
    'climb.betaCue': '詳細',
    'climb.betaAndHolds': 'ムーブ・ホールド',
    'climb.defaultNotes': '指定ホールド以外は使用不可。特に記載がない限り足自由です。',
    'climb.setBy': 'セット: {name}',
    'climb.gymCircuit': 'ジム常設課題',
    'climb.edit': '編集',
    'climb.delete': '削除',
    'climb.shareQr': '共有 / QR',
    'climb.leaderboard': 'ランキング',
    'climb.openLeaderboardAria': '課題の完登ランキングを開く',
    'climb.viewAll': 'すべて見る',
    'climb.view': '見る ›',
    'climb.beFirst': '初登を狙う ›',
    'climb.faOpenBar': '★ 初登 募集中',
    'climb.faOpenTitle': '初登 募集中',
    'climb.faOneSummary': '初登 {name}',
    'climb.secondOpenSuffix': '・2登目 空き',
    'climb.thirdOpenSuffix': '・3登目 空き',
    'climb.yourRankCompact': 'あなた #{rank}・{total}',
    'climb.yourRankDesk': 'あなたの順位: <strong>#{rank}</strong>',

    // Ascent Buttons & Flash
    'ascent.zone': 'ゾーン',
    'ascent.zoned': 'ゾーン済',
    'ascent.zoneImpliedAria': 'ゾーン到達済み（完登に含む）',
    'ascent.markZoneAria': 'ゾーンを記録',
    'ascent.top': '完登',
    'ascent.markTopped': '完登を記録',
    'ascent.topped': '完登済み',
    'ascent.flashTag': '一撃をマーク',
    'ascent.flashTagged': '一撃（1トライ目）',
    'ascent.flashTapRemoveAria': '一撃を記録済み — タップで解除',
    'ascent.flashTapAddAria': '一撃（1トライ目）として記録',
    'ascent.flashTitle': '一撃（フラッシュ）',
    'ascent.flashPill': '⚡ 一撃',
    'ascent.setter': 'セッター',
    'ascent.setterFlash': 'セッター · ⚡',
    'ascent.you': 'あなた',
    'ascent.archived': 'アーカイブ',
    'ascent.toppedArchived': '完登 · 終了課題',
    'ascent.archivedClimb': 'アーカイブ課題',

    // Podium Labels
    'podium.faShort': '★ 初登',
    'podium.faFull': '初登（★ FA）',
    'podium.2ndShort': '2登目',
    'podium.2ndFull': '第2登',
    'podium.3rdShort': '3登目',
    'podium.3rdFull': '第3登',
    'podium.faOpen': '初登 空き',
    'podium.2ndOpen': '2登目 空き',
    'podium.3rdOpen': '3登目 空き',

    // Setter Dock
    'setter.controlsAria': '課題作成ツール',
    'setter.startStyleAria': 'スタートホールドの種類',
    'setter.moreRolesAria': '追加のホールド種別',
    'setter.paintToolAria': 'ホールド選択ツール',
    'setter.startStd': '標準',
    'setter.startLeft': '左手',
    'setter.startRight': '右手',
    'setter.startMatch': 'マッチ',
    'setter.toolStart': 'スタート',
    'setter.toolStartL': '左開始',
    'setter.toolStartR': '右開始',
    'setter.toolMatch': 'マッチ',
    'setter.toolHold': 'ホールド',
    'setter.toolTop': 'トップ',
    'setter.toolMore': 'その他',
    'setter.toolZone': 'ゾーン',
    'setter.toolFoot': 'フット',
    'setter.toolHand': 'ハンド',
    'setter.toolErase': '消去',
    'setter.undoAria': '直前の操作を取り消す',
    'setter.undo': '戻す',
    'setter.clear': 'クリア',
    'setter.cancel': 'キャンセル',
    'setter.next': '次へ',
    'setter.legendLRStart': '左右スタート',
    'setter.legendMatchStart': 'マッチスタート',
    'setter.legendStart': 'スタート',
    'setter.legendHoldAny': 'ホールド（手足自由）',
    'setter.legendZone': 'ゾーン',
    'setter.legendFoot': 'フット限定',
    'setter.legendHand': 'ハンド限定',
    'setter.legendTop': 'トップ',

    // Save / Publish Modal
    'save.titlePublish': '課題を公開',
    'save.titleUpdate': '課題を保存',
    'save.climbName': '課題名',
    'save.climbNamePlaceholder': '例: D壁ヒールフック',
    'save.gradeLabel': 'グレード（級・段）',
    'save.gradeAria': 'グレードを選択',
    'save.yourName': 'クライマー名',
    'save.yourNamePlaceholder': 'セッター名（任意）',
    'save.betaLabel': 'ムーブ・補足',
    'save.optional': '（任意）',
    'save.betaPlaceholder': '左サイドプルからリップへヒールフック…',
    'save.selfFaTitle': '完登済みとして公開',
    'save.selfFaSub': '公開と同時に初登（★ FA）を記録する',
    'save.gymTapeToggle': 'ジムのテープ課題として登録',
    'save.tapeColor': 'テープの色',
    'save.tapeNumber': 'テープ番号・記号',
    'save.tapeNumberPlaceholder': '例: 緑 #6、赤 3G',
    'save.back': '戻る',
    'save.btnPublish': '課題を公開',
    'save.btnSave': '変更を保存',
    'save.btnPublishing': '公開中…',
    'save.warnMissing': '{missing}ホールドが未設定ですが、このまま公開することもできます。',
    'save.creditAdmin': '管理者として編集中 · 元の作成者（{author}）のクレジットは維持されます',
    'save.creditLinked': '{name} としてクラウドに公開します',
    'save.creditAnon': '{name} として公開します · 設定からGoogle連携で複数端末に同期',
    'save.creditLocal': '{name} としてこの端末に保存します',
    'save.creditDevice': 'この端末に保存 · QRコードですぐに共有できます',
    'save.defaultClimbName': '{grade}の課題',
    'save.summaryStart': 'スタート {n}',
    'save.summaryTop': 'トップ {n}',
    'save.tapeAria': '{color}のテープ',

    // Share / QR Modal
    'qr.titleShare': '課題を共有',
    'qr.titlePublished': '課題を公開しました',
    'qr.captionShare': 'スマホで読み取るとこの課題を直接開けます。',
    'qr.captionPublished': '壁に公開されました。QRコードやリンクで仲間に共有できます。',
    'qr.aria': 'QRコード',
    'qr.linkAria': '共有リンク',
    'qr.copyAria': 'リンクをコピー',
    'qr.copy': 'コピー',
    'qr.copied': 'コピー完了',
    'qr.copyFailed': 'コピーできませんでした',
    'qr.nativeShare': '友だちに共有',
    'qr.saveSvg': 'QR画像を保存（SVG）',
    'qr.doneClimb': '完了して登る',

    // Profile Modal (Logbook + Settings)
    'profile.title': 'プロフィール',
    'profile.tabsAria': 'プロフィールメニュー',
    'profile.tabLogbook': 'ログブック',
    'profile.tabSettings': '設定',
    'profile.guestName': 'ゲストクライマー',
    'profile.climberFallback': 'クライマー',
    'profile.friendFallback': '仲間',
    'profile.customize': '編集',
    'profile.customizeBadgeAria': 'バッジをカスタマイズ',
    'profile.statusAdmin': 'Google連携済み · 管理者',
    'profile.statusSynced': 'Google連携済み',
    'profile.statusAnonCloud': 'ゲスト · クラウド接続中',
    'profile.statusLocal': 'この端末に保存',
    'profile.statTopped': '完登',
    'profile.statZoned': 'ゾーン',
    'profile.statBest': '最高',
    'profile.statSet': '作成',
    'profile.trophyAria': '表彰台や一撃で絞り込む',
    'profile.trophyFa': '★ 初登 {n}',
    'profile.trophy2nd': '2登目 · {n}',
    'profile.trophy3rd': '3登目 · {n}',
    'profile.trophyFlash': '⚡ 一撃 {n}',
    'profile.progress': '進捗',
    'profile.progressViewAria': '進捗の表示切替',
    'profile.progressGrades': 'グレード',
    'profile.progressWalls': '壁別',
    'profile.pyramidEmpty': '課題を完登またはゾーンするとグレード分布が表示されます。',
    'profile.wallCovAria': '{wall}: {total}課題中{topped}課題完登',
    'profile.collection': 'マイ記録',
    'profile.colSortAria': 'マイ記録の並び順を変更',
    'profile.colSortTitle': '並び替え',
    'profile.colSort.recent': '最新',
    'profile.colSort.hardest': '高難度',
    'profile.colSort.wall': '壁順',
    'profile.colSort.podiums': 'トップ3',
    'profile.refresh': '更新',
    'profile.colFilterAria': '記録を絞り込む',
    'profile.filterTop': '完登',
    'profile.filterPodium': 'トップ3',
    'profile.filterZone': 'ゾーン',
    'profile.filterSet': '作成',
    'profile.filterAll': 'すべて',
    'profile.activeFilterPrefix': '絞り込み: {parts}',
    'profile.clearFilter': '解除 ×',
    'profile.searchPlaceholder': '課題名・壁・セッターで検索…',
    'profile.searchAria': 'マイ記録を検索',
    'profile.emptyDefault': '課題のゾーンや完登を記録すると、ここにコレクションが貯まります。',
    'profile.emptySet': '「+」ボタンから自分のオリジナル課題を作成してみましょう。',
    'profile.emptyFiltered': '絞り込み条件に一致する記録がありません。',
    'profile.exploreWalls': '課題を探す',
    'profile.backupTitle': 'ゲスト記録をバックアップ',
    'profile.backupSubDefault': 'Google連携で別のスマホにも記録を引き継げます',
    'profile.backupSubDetail': '{summary}を他の端末にも引き継げます',
    'profile.backupLink': '連携',
    'profile.shareRowQrAria': '{name}のQRコードを共有',
    'profile.shareRowQrTitle': 'QRを共有',

    // Settings Groups
    'settings.identity': 'クライマー情報',
    'settings.saved': '保存済み',
    'settings.namePlaceholder': 'ニックネームを入力',
    'settings.save': '保存',
    'settings.badgeColor': 'バッジカラー',
    'settings.badgeColorAria': 'バッジカラーを選択',
    'settings.badgeIcon': 'バッジアイコン',
    'settings.badgeIconAria': 'バッジアイコンを選択',
    'settings.badgeColorOptAria': '{name}のバッジカラー',
    'settings.badgeIconOptAria': '{name}のバッジアイコン',
    'settings.useGooglePhoto': 'Googleプロフィール写真を使う',
    'settings.identityNote': '作成した課題、完登ランキング、初登クレジットに表示されます。',
    'settings.appearance': '表示とクライミング',
    'settings.language': '言語 / Language',
    'settings.languageAria': '表示言語',
    'settings.theme': 'テーマ',
    'settings.themeAria': 'カラーテーマ',
    'settings.themeDark': 'ダーク',
    'settings.themeLight': 'ライト',
    'settings.themeSystem': '自動',
    'settings.gradeLabels': 'グレード表記',
    'settings.gradeScaleAria': 'グレード表記スタイル',
    'settings.gradeJp': '級・段のみ',
    'settings.gradeJpV': '級・段 + Vグレード',
    'settings.spotlightTitle': 'ウォール・スポットライト',
    'settings.spotlightSub': '課題表示中に周囲のホールドを暗くする',
    'settings.outlinesTitle': '探索時のホールド輪郭',
    'settings.outlinesSub': '壁の閲覧中もホールドの輪郭をうっすら表示',
    'settings.startWallTitle': '起動時の壁',
    'settings.startWallSub': 'QR以外から開いたときの初期カメラ',
    'settings.rememberLast': '前回見た壁',
    'settings.hapticsTitle': '触覚フィードバック',
    'settings.hapticsSub': 'タップや完登時に軽い振動でお知らせ',
    'settings.accountData': 'アカウントとデータ',
    'settings.googleLinked': 'Google連携済み',
    'settings.googleSyncedSub': '完登記録・プロフィール・課題を端末間で自動同期',
    'settings.syncNow': '今すぐ同期',
    'settings.signOut': 'ログアウト',
    'settings.googleLinkDesc': '完登記録・作成課題・初登クレジットをクラウドに保存します。ゲスト記録もそのまま引き継がれます。',
    'settings.linkGoogle': 'Googleアカウントを連携',
    'settings.exportJson': 'JSON書き出し',
    'settings.importBackup': 'バックアップ読込',
    'settings.resetCache': 'ローカルキャッシュをリセット',
    'settings.gymTools': 'ジム管理ツール',
    'settings.qrPlacardsTitle': '壁別QRポスター作成',
    'settings.qrPlacardsSub': '入口用・各壁専用の印刷用QRを作成',
    'settings.adminFold': '管理者: Firebase・初期課題ツール',
    'settings.seedCloudBtn': '初期課題をFirestoreに一括登録',
    'settings.connect': '接続',
    'settings.disconnect': '切断',

    // Ascents / Leaderboard Modal
    'ascents.tabsAria': 'ランキング表示切替',
    'ascents.tabTops': '完登',
    'ascents.tabZones': 'ゾーン',
    'ascents.loading': 'ランキングを読み込み中…',
    'ascents.zeroTitle': '初登 募集中',
    'ascents.zeroNone': 'まだ完登記録がありません。最初の完登で★初登を獲得できます。',
    'ascents.zeroAnon': '匿名ゲストによる{tops}があります。ニックネームを設定して★初登を獲得しましょう。',
    'ascents.zeroStarter': '常設サンプル課題はローカル記録のみ対応しています。',
    'ascents.orderTitle': '完登順',
    'ascents.zonesKicker': '現在トライ中（ゾーン到達）のクライマー',
    'ascents.zonesLoading': 'ゾーン記録を読み込み中…',
    'ascents.zonesEmpty': 'まだ名前付きのゾーン到達記録はありません。',
    'ascents.anonMore': 'ほか匿名ゲストの完登 {count}名',
    'ascents.yourRank': 'あなたの順位',
    'ascents.yourRankOf': '全{total}名中 · あなたの順位',
    'ascents.jumpUp': '自分の位置へ ↑',
    'ascents.claimPodiumSub': 'この課題を完登済みです。ニックネームを登録して表彰台に載せましょう。',
    'ascents.claimBoardSub': 'この課題を完登済みです。ニックネームを登録してランキングに載せましょう。',
    'ascents.claimBtn': '登録する',
    'ascents.claimingBtn': '登録中…',
    'ascents.claimedToast': '{name} として{badge}を獲得しました！',
    'ascents.claimedSpotLabel': 'ランキング登録',

    // Climber Mini-Profile Modal
    'climber.backAscents': 'ランキング',
    'climber.title': 'クライマー',
    'climber.titleMe': '公開プロフィール',
    'climber.subOther': 'ジムクライマー',
    'climber.subMe': '他のクライマーからの見え方',
    'climber.subBest': '最高グレード {grade}',
    'climber.statTopped': '完登',
    'climber.statSet': '作成',
    'climber.statFas': '初登',
    'climber.tabsAria': 'クライマーのアクティビティ',
    'climber.tabSets': '作成した課題',
    'climber.tabSends': '最近の記録',
    'climber.setsEmpty': 'まだ作成した課題はありません。',
    'climber.sendsLoading': '記録を読み込み中…',
    'climber.sendsEmpty': '公開されている完登記録はまだありません。',

    // Gym QR Placards Modal
    'gymQr.backSettings': '設定',
    'gymQr.title': '壁別QRポスター',
    'gymQr.sub': 'ジム入口や各壁に貼れる、その壁を直接開く印刷用QRポスターを作成できます。',
    'gymQr.chooseWallAria': 'QRの対象ウォールを選択',
    'gymQr.urlAria': 'ジムQRのURL',
    'gymQr.copyUrlAria': 'URLをコピー',
    'gymQr.downloadSvg': 'ポスターを保存（SVG）',
    'gymQr.print': '印刷する',
    'gymQr.placardLine1': 'スキャンして課題を見る・完登を記録',
    'gymQr.placardLine2': '3Dジムトポ · アプリのインストール不要',
    'gymQr.printTitle': 'Open Climb QRポスター',

    // Confirmation Dialogs
    'confirm.defaultTitle': '確認',
    'confirm.defaultDesc': '実行してもよろしいですか？',
    'confirm.defaultOk': '実行',
    'confirm.defaultCancel': 'キャンセル',
    'confirm.discardTitle': '下書きを破棄しますか？',
    'confirm.discardEditDesc': 'この課題のホールド変更内容は保存されていません。破棄してもよろしいですか？',
    'confirm.discardNewDesc': '{n}個のホールドが選択されています。作成中の内容を破棄しますか？',
    'confirm.discardOk': '破棄する',
    'confirm.discardCancel': '編集を続ける',
    'confirm.clearHoldsTitle': 'ホールドをすべて消去しますか？',
    'confirm.clearHoldsDesc': '選択中の{n}個のホールドをすべてクリアします。',
    'confirm.clearOk': 'クリア',
    'confirm.keep': '残す',
    'confirm.deleteClimbTitle': '課題を削除しますか？',
    'confirm.deleteClimbDesc': '「{name}」を完全に削除します。この操作は取り消せません。',
    'confirm.deleteOk': '削除する',
    'confirm.removePodiumTitle': '{rank}を取り消しますか？',
    'confirm.removePodiumDesc': '「{name}」の完登を取り消すと{rank}の表彰台枠を失います。再度完登しても新しい日時になります。',
    'confirm.removeTopTitle': 'この完登を取り消しますか？',
    'confirm.removeTopDesc': '「{name}」の完登記録とタイムスタンプを削除します。再完登すると順位がリセットされます。',
    'confirm.removeTopOk': '完登を取り消す',
    'confirm.keepTop': '完登を残す',
    'confirm.resetCacheTitle': 'ローカルキャッシュをリセットしますか？',
    'confirm.resetCacheDesc': 'このブラウザのゲスト記録・キャッシュ・設定を消去します。Google連携済みのクラウドデータは安全に残ります。',
    'confirm.resetCacheOk': 'リセットする',
    'confirm.signOutTitle': 'Googleからログアウトしますか？',
    'confirm.signOutDesc': '共有端末保護のためこのブラウザの同期済み記録を消去し、ゲストとして続行します。クラウドのデータは残ります。',
    'confirm.signOutOk': 'ログアウト',
    'confirm.staySignedIn': 'ログインを維持',

    // Toasts & Announcements
    'toast.notificationsAria': 'お知らせ',
    'toast.dismissAria': 'お知らせを閉じる',
    'toast.restoredDraft': '保存前のホールド下書きを復元しました',
    'toast.alreadyTopped': 'すでに完登済みです — 解除するには「完登済み」をタップ',
    'toast.topped': '「{name}」を完登しました{badge}',
    'toast.toppedBadgeFa': ' · ★ 初登',
    'toast.toppedBadge2nd': ' · 2登目',
    'toast.toppedBadge3rd': ' · 3登目',
    'toast.actionClaim': '名前を登録',
    'toast.actionAddName': '名前を追加',
    'toast.zoned': '「{name}」でゾーン到達を記録',
    'toast.clearedAscent': '記録を取り消しました',
    'toast.flashOn': '一撃（1トライ目）を記録しました',
    'toast.flashOff': '一撃タグを外しました',
    'toast.deletedClimb': '「{name}」を削除しました',
    'toast.nameSavedAnnounce': 'ニックネームを「{name}」に保存しました',
    'toast.googleLinked': 'Googleアカウントを連携しました（{name}）',
    'toast.googleMerged': '{name} としてログイン · ゲスト記録を統合しました',
    'toast.googleSignedIn': '{name} としてログインしました',
    'toast.googleDomainErr': 'Firebase Auth の承認済みドメインにこのURLを追加してください',
    'toast.googleErr': 'Googleアカウントを連携できませんでした',
    'toast.exportedJson': 'ログブックのバックアップ（JSON）を書き出しました',
    'toast.invalidBackup': 'Open Climb の有効なバックアップファイルではありません。',
    'toast.importedBackup': 'バックアップを読み込みました',
    'toast.importFailed': '読み込みに失敗しました: {msg}',
    'toast.cacheCleared': 'ローカルキャッシュをリセットしました',
    'toast.cloudNotReady': 'クラウド同期の準備ができていません',
    'toast.adminSeedReq': 'Firestore /admins に登録された管理者メールでログインしてください',
    'toast.seededCount': '初期課題 {n}本をFirestoreに登録しました',
    'toast.seededAllDone': '初期課題はすべてFirestoreに登録済みです',
    'toast.tapHoldFirst': 'まず壁のホールドを1つ以上タップしてください',
    'toast.permissionDenied': '権限がありません — 作成者または管理者のみ編集できます',
    'toast.updatedClimb': '「{name}」を更新しました',
    'toast.openedShared': '「{name}」（{grade}）を開きました',
    'toast.signedOut': 'ログアウトしました — ゲストとして続行します',
    'toast.climbsSynced': '課題一覧を最新に更新しました',
    'toast.allowPopupsPrint': '印刷するにはポップアップを許可するか、SVGを保存してください',
    'toast.cloudConnected': 'クラウドに接続しました',
    'toast.configSavedCheck': '設定を保存しました（キーを確認してください）',
    'toast.invalidJson': 'JSONの形式が正しくありません: {msg}',
    'toast.disconnectedCloud': 'クラウド接続を解除しました',
    'toast.loadError': '読み込みエラー: {msg}',
    'toast.langSwitched': '言語を日本語に切り替えました',

    // Close aria
    'common.close': '閉じる',
    'common.gym': 'ジム',
    'common.wall': '壁',

    // Language Welcome Dialog (Bilingual intentionally!)
    'langModal.title': '言語を選択 · Choose Language',
    'langModal.sub': 'あとからプロフィール設定でいつでも切り替えられます。',
    'langModal.subEn': 'You can switch anytime in Profile Settings.',

    // v13 Fixes & Core Polish
    'browse.resetFilters': 'フィルターを解除',
    'browse.searchPlaceholder': '課題名・セッター・テープで検索…',
    'browse.searchToggleAria': '課題を検索',
    'browse.searchShort': '検索',
    'browse.filterExactBtn': '級を指定',
    'browse.filterFaOpen': '★ 初登空き',
    'browse.filterProjects': '宿題',
    'browse.filterTapeAll': '全テープ',
    'browse.sort.rated': 'おすすめ',
    'climb.anonOthersCount': 'ほか {n}名の完登',
    'climb.bookmarkAdd': '宿題に保存',
    'climb.bookmarkSaved': '宿題に保存済み',
    'climb.officialBadge': '公式',
    'save.nameRequired': '課題名を入力してください',
    'save.defaultClimbTitle': '{grade} 課題',
    'save.betaUrlLabel': '参考動画URL（任意）',
    'save.betaUrlPlaceholder': 'Instagram / YouTube / X のリンク',
    'save.betaUrlInvalid': 'Instagram・YouTube・X・TikTok の https:// URL を入力してください',
    'setter.redo': 'やり直す',
    'setter.heatmap': '使用頻度',
    'setter.heatmapTitle': 'よく使われるホールドと未使用ホールドを可視化',
    'setter.holdLimitWarn': '1課題につき最大45ホールドまで設定できます',
    'qr.tooLongFallback': 'リンクをコピーしてください',
    'qr.ariaLabel': 'スキャン用QRコード',
    'toast.inAppBrowserGoogle': '{app}内ブラウザではGoogleログインが制限されます。メニューから Safari / Chrome で開いてください。',
    'toast.routeNotFound': '指定された課題は見つかりませんでした',
    'toast.syncOfflinePending': 'オフラインのため端末に保存しました（接続時に再同期します）',
    'toast.deleteFailed': '課題を削除できませんでした（権限または通信を確認してください）',
    'toast.projectAdded': '「{name}」を宿題リストに追加しました',
    'toast.projectRemoved': '宿題リストから外しました',
    'toast.webglRestored': '3D表示を復帰しました',
    'toast.invalidConfig': 'apiKey と projectId を含む有効な設定を入力してください',

    // Bucket A: Reverse Hold Lookup (IDEA-1) & Story Send Card (IDEA-2)
    'holdSearch.matches': 'このホールドを使う課題（{n}本）',
    'holdSearch.empty': 'このホールドを使う課題はまだありません',
    'holdSearch.setWithHold': 'このホールドで課題を作成',
    'holdSearch.closeAria': 'ホールド検索を閉じる',
    'card.tabQr': 'QR共有',
    'card.tabStory': '画像カード',
    'card.ratioStory': 'ストーリー (9:16)',
    'card.ratioPost': '投稿 (4:5)',
    'card.downloadPng': '画像を保存 (PNG)',
    'card.shareImage': 'SNSで共有',
    'card.savedToast': '完登カードを保存しました',
    'card.stampFa': '★ 初登 · FIRST ASCENT',
    'card.stampFlash': '⚡ 一撃 · FLASH',
    'card.stampTop': '✓ 完登 · TOPPED',
    'card.stampZone': '◆ ゾーン · ZONED',
    'card.stampOpen': '3D ボルダリング課題',
    'card.scanFooter': 'QRで3D課題を開く',

    // Bucket B: Today's Session & Calendar (IDEA-6), Warm-Up (IDEA-7)
    'session.todayTitle': '今日のセッション',
    'session.summary': '{tops}完登 · {flashes}一撃 · 最高 {best}',
    'session.summaryNoFlash': '{tops}完登 · 最高 {best}',
    'session.shareBtn': 'セッションを共有',
    'progress.calendarTab': 'カレンダー',
    'calendar.daysThisMonth': '今月 {n}日登攀',
    'calendar.noSends': 'この月の完登記録はまだありません',
    'calendar.weekdays': '日,月,火,水,木,金,土',
    'explore.menuAria': 'アップ提案・おまかせ課題',
    'explore.chipShort': '提案',
    'explore.warmupBtn': 'アップ提案',
    'explore.randomBtn': 'おまかせ未完登',
    'explore.warmupTitle': 'ウォームアップを組む',
    'explore.warmupSub': '今日の目標グレードを選ぶと、壁の傾斜に合わせてやさしい順に5本ピックアップします。',
    'explore.targetGrade': '今日の目標グレード',
    'explore.startWarmup': 'この5本でスタート',
    'explore.warmupBanner': 'アップ {idx}/{total}',
    'explore.warmupExit': '終了',
    'explore.randomEmpty': '条件に合う未完登の課題がありません',
    'explore.randomToast': 'おまかせ課題: 「{name}」',

    // Bucket B: Quality Recommend, Felt Grade (IDEA-8) & Spoiler Beta / Height (IDEA-9)
    'feedback.toggleOpen': 'おすすめ・体感グレード・動画を添える',
    'feedback.toggleEdit': 'あなたの評価・動画を編集',
    'feedback.recommend': 'おすすめ',
    'feedback.recommended': 'おすすめ済み',
    'feedback.feltGrade': '体感グレード',
    'feedback.feltKeep': '適正（{grade}）',
    'feedback.soft': '甘め',
    'feedback.fair': '適正',
    'feedback.hard': '辛め',
    'feedback.consensus': '体感 {grade}',
    'feedback.recommendCount': '★ {n}',
    'feedback.save': '評価を保存',
    'feedback.savedToast': '評価・ムーブを保存しました',
    'beta.spoilerBtn': '完登動画・ムーブヒントを見る（ネタバレ注意）',
    'beta.spoilerHide': '完登動画・ムーブヒントを隠す',
    'beta.watchVideo': '動画を見る',
    'beta.tipLabel': '1行ムーブメモ（任意）',
    'beta.tipPlaceholder': '例: 右ヒールからデッドで保持',
    'beta.videoLabel': '完登動画リンク（任意）',
    'beta.videoPlaceholder': 'Instagram / YouTube / X のURL',
    'beta.empty': '登録された動画・ムーブメモはまだありません',
    'beta.setterVideo': 'セッター参考動画',
    'profile.heightLabel': '身長（任意・ムーブ参考用）',
    'profile.heightPlaceholder': '例: 168',
    'profile.heightUnit': 'cm',
    'profile.heightDisplay': '{cm}cm',

    // Bucket D: Gym Pulse (IDEA-15), Mastery Badges & Crew Pins (IDEA-16)
    'pulse.btnAria': 'ジムの最新アクティビティ',
    'pulse.btnTitle': 'ジムの最新',
    'pulse.title': 'ジムの最新',
    'pulse.sub': '直近の完登・初登と新しく公開された課題',
    'pulse.empty': '最近のアクティビティはまだありません',
    'pulse.topped': 'が完登',
    'pulse.flashed': 'が一撃完登',
    'pulse.fa': 'が ★初登',
    'pulse.newClimb': 'が新課題を公開',
    'pulse.refresh': '更新',
    'badge.sectionTitle': 'マイルストーン',
    'badge.wallMaster': '{wall}コンプリート',
    'badge.gradeMaster': '{grade} 全完',
    'badge.faHunter': '初登ハンター ({n})',
    'badge.popularSetter': '人気セッター ({n}完登)',
    'crew.sectionTitle': '仲間（ピン留め）',
    'crew.empty': 'ランキングやプロフィールQRから仲間をピン留めできます。',
    'crew.pinBtn': '仲間に追加',
    'crew.pinnedBtn': '仲間（追加済み）',
    'crew.shareProfileAria': 'プロフィールQRを共有',
    'crew.shareProfileTitle': 'プロフィールを共有',
    'crew.shareProfileSub': 'ジムで仲間にスキャンしてもらうと、あなたのログや作成課題をすぐ見られます。',
    'crew.pinnedToast': '{name} を仲間に追加しました',
    'crew.unpinnedToast': '仲間リストから外しました',
    'crew.maxLimit': '仲間は最大15人までピン留めできます',

    // Admin Studio & Broken Hold Reports (IDEA-13)
    'report.menuBtn': 'ホールド回り・問題を報告',
    'report.title': '課題・ホールドの問題を報告',
    'report.sub': 'ホールドが回る・欠けている・テープ剥がれなど、ジムスタッフに知らせます。',
    'report.reasonLabel': '内容',
    'report.reasonSpinning': 'ホールドが回る',
    'report.reasonBroken': '破損・ひび割れ',
    'report.reasonTape': 'テープ剥がれ・表示ズレ',
    'report.reasonHolds': '登録ホールドの誤り',
    'report.reasonOther': 'その他',
    'report.notePlaceholder': 'どのホールドか簡単にメモ（任意）',
    'report.submit': 'スタッフに報告する',
    'report.submittedToast': '報告を送信しました。ご協力ありがとうございます！',
    'admin.studioTitle': '管理者スタジオ',
    'admin.officialToggle': '公式ジム課題として公開',
    'admin.officialToggleSub': '公式バッジを表示し、管理者のみ編集可にします',
    'admin.saveAndNext': '公開して次の課題を作成',
    'admin.balanceBtn': '課題バランス分析',
    'admin.balanceTitle': '壁 × グレード課題バランス',
    'admin.balanceSub': '現在の公開課題の分布と、未完登のまま残っている課題を確認できます。',
    'admin.balanceZeroSends': 'まだ0完登の課題（{n}本）',
    'admin.batchQrBtn': '全壁まとめ印刷 / 課題シール',
    'admin.batchQrTitle': 'まとめQR印刷・課題シール',
    'admin.batchQrSub': '入口＋A壁〜F壁の一括ポスターや、スタート横に貼れる課題別ミニQRシールを作成できます。',
    'admin.batchQrAllWalls': '入口＋全壁ポスターを一括印刷',
    'admin.batchQrStickers': '現在の表示課題をミニシール印刷',
    'admin.reportsBtn': 'ホールド報告キュー',
    'admin.reportsTitle': 'ホールド・課題報告',
    'admin.reportsEmpty': '現在オープンな報告はありません。',
    'admin.reportResolve': '対応済みにする',
    'admin.reportReopen': '再オープン',
    'admin.reportResolved': '対応済み',
    'admin.reportOpen': '未対応',
    'admin.reportDelete': '削除',
    'admin.openCount': '{n}件 未対応',
  },

  en: {
    'doc.title': 'Open Climb — Interactive Bouldering Map',

    // Stage & Loading
    'stage.aria': 'Interactive bouldering wall',
    'stage.glAria': 'Interactive 3D bouldering gym. Drag to orbit, pinch to zoom, tap holds when setting a climb.',
    'stage.flatAria': 'Unfolded 2D climbing wall strip',
    'stream.loading': 'Loading walls',
    'stream.progress': 'Loading walls {loaded}/{total}',

    // Top HUD
    'hud.reframeAria': 'Reframe wall',
    'hud.reframeTitle': 'Reframe',
    'hud.profileAria': 'Profile and settings',
    'hud.profile': 'Profile',
    'hud.climbs': 'Climbs',
    'hud.wallViewAria': 'Wall view mode',
    'hud.shareAria': 'Share climb or QR code',
    'hud.shareTitle': 'Share / QR',
    'hud.moreAria': 'More actions',
    'hud.moreTitle': 'More actions',
    'hud.recenter': 'Reframe climb',
    'hud.brightenWall': 'Brighten full wall',
    'hud.dimWall': 'Dim surrounding wall',
    'hud.editHolds': 'Edit holds & beta',
    'hud.deleteClimb': 'Delete climb',
    'hud.newClimb': 'New Climb',
    'hud.editClimb': 'Edit Climb',
    'hud.setterViewAria': 'Setter view mode',
    'hud.setterWallAria': 'Jump to wall while setting',
    'hud.setterHint': 'Pick a wall above to zoom in, then tap holds',
    'hud.zoomOutAria': 'Zoom out 2D wall',
    'hud.zoomInAria': 'Zoom in 2D wall',

    // Spatial Launch Dock & Tray
    'spatial.navAria': 'Wall and climb navigation',
    'spatial.selectWallAria': 'Select climbing wall',
    'spatial.allClimbs': 'All Climbs',
    'spatial.wallClimbs': '{wall} Climbs',
    'spatial.setOrbAria': 'Set a new climb',
    'spatial.setOrbTitle': 'Set a new climb',
    'tray.asideAria': 'Bouldering climbs',
    'tray.grabAria': 'Drag to resize or collapse climb tray',
    'tray.filterWallAria': 'Filter climbs by wall',

    // Browse Catalog
    'browse.categoriesAria': 'Climb categories',
    'browse.custom': 'Custom',
    'browse.gymTape': 'Gym Tape',
    'browse.sortAria': 'Change climb sort order',
    'browse.sortTitle': 'Sort climbs',
    'browse.sort.grade': 'Grade',
    'browse.sort.newest': 'Newest',
    'browse.sort.popular': 'Popular',
    'browse.setBtn': 'Set',
    'browse.filteredTo': 'Filtered to {wall}',
    'browse.allWalls': 'All walls',
    'browse.filterCustomAria': 'Filter custom climbs by grade',
    'browse.filterGymAria': 'Filter gym tape climbs by grade',
    'browse.listCustomAria': 'Custom climbs',
    'browse.listGymAria': 'Gym tape circuits',
    'browse.filterAny': 'Any',
    'browse.filterUnsent': 'Unsent',
    'browse.emptyWall': 'No {cat} match on {wall}.',
    'browse.emptyFilter': 'No {cat} match this filter.',
    'browse.catCustom': 'custom climbs',
    'browse.catGym': 'gym tape climbs',
    'browse.showAllWalls': 'Show all walls',
    'browse.resetFilters': 'Reset filters',
    'browse.faOpen': '★ FA open',

    // Climb View
    'climb.controlsAria': 'Active climb controls',
    'climb.prevAria': 'Previous climb',
    'climb.nextAria': 'Next climb',
    'climb.betaCue': 'Beta',
    'climb.betaAndHolds': 'Beta & Holds',
    'climb.defaultNotes': 'All marked holds are hand & foot OK unless tagged otherwise.',
    'climb.setBy': 'Set by {name}',
    'climb.gymCircuit': 'Gym Circuit',
    'climb.edit': 'Edit',
    'climb.delete': 'Delete',
    'climb.shareQr': 'Share / QR',
    'climb.leaderboard': 'Leaderboard',
    'climb.openLeaderboardAria': 'Open climb leaderboard',
    'climb.viewAll': 'View all',
    'climb.view': 'View ›',
    'climb.beFirst': 'Be first ›',
    'climb.faOpenBar': '★ First Ascent open',
    'climb.faOpenTitle': 'First Ascent Open',
    'climb.faOneSummary': 'FA {name}',
    'climb.secondOpenSuffix': '· 2nd open',
    'climb.thirdOpenSuffix': '· 3rd open',
    'climb.yourRankCompact': 'You #{rank} · {total}',
    'climb.yourRankDesk': 'Your rank: <strong>#{rank}</strong>',

    // Ascent Buttons & Flash
    'ascent.zone': 'Zone',
    'ascent.zoned': 'Zoned',
    'ascent.zoneImpliedAria': 'Zoned (implied by Top)',
    'ascent.markZoneAria': 'Mark Zone',
    'ascent.top': 'Top',
    'ascent.markTopped': 'Mark Topped',
    'ascent.topped': 'Topped',
    'ascent.flashTag': 'Tag as Flash (1st try)',
    'ascent.flashTagged': 'Flashed (1st try)',
    'ascent.flashTapRemoveAria': 'Flashed (1st try) — tap to remove',
    'ascent.flashTapAddAria': 'Tag as Flash (1st try)',
    'ascent.flashTitle': 'Flash (1st try)',
    'ascent.flashPill': '⚡ Flash',
    'ascent.setter': 'Setter',
    'ascent.setterFlash': 'Setter · ⚡',
    'ascent.you': 'You',
    'ascent.archived': 'Archived',
    'ascent.toppedArchived': 'Topped · Archived',
    'ascent.archivedClimb': 'Archived Climb',

    // Podium Labels
    'podium.faShort': '★ FA',
    'podium.faFull': 'First Ascent (★ FA)',
    'podium.2ndShort': '2nd',
    'podium.2ndFull': '2nd Ascent',
    'podium.3rdShort': '3rd',
    'podium.3rdFull': '3rd Ascent',
    'podium.faOpen': 'FA Open',
    'podium.2ndOpen': '2nd Open',
    'podium.3rdOpen': '3rd Open',

    // Setter Dock
    'setter.controlsAria': 'Route builder controls',
    'setter.startStyleAria': 'Start hold style',
    'setter.moreRolesAria': 'Additional hold roles',
    'setter.paintToolAria': 'Hold painting tool',
    'setter.startStd': 'Standard',
    'setter.startLeft': 'Left',
    'setter.startRight': 'Right',
    'setter.startMatch': 'Match',
    'setter.toolStart': 'Start',
    'setter.toolStartL': 'Start L',
    'setter.toolStartR': 'Start R',
    'setter.toolMatch': 'Match',
    'setter.toolHold': 'Hold',
    'setter.toolTop': 'Top',
    'setter.toolMore': 'More',
    'setter.toolZone': 'Zone',
    'setter.toolFoot': 'Foot',
    'setter.toolHand': 'Hand',
    'setter.toolErase': 'Erase',
    'setter.undoAria': 'Undo last hold',
    'setter.undo': 'Undo',
    'setter.clear': 'Clear',
    'setter.cancel': 'Cancel',
    'setter.next': 'Next',
    'setter.legendLRStart': 'L / R Start',
    'setter.legendMatchStart': 'Match Start',
    'setter.legendStart': 'Start',
    'setter.legendHoldAny': 'Hold (Any)',
    'setter.legendZone': 'Zone',
    'setter.legendFoot': 'Foot Only',
    'setter.legendHand': 'Hand Only',
    'setter.legendTop': 'Top',

    // Save / Publish Modal
    'save.titlePublish': 'Publish Climb',
    'save.titleUpdate': 'Update Climb',
    'save.climbName': 'Climb Name',
    'save.climbNamePlaceholder': 'e.g. Prow Heel Hook',
    'save.gradeLabel': 'Grade (Kyū / Dan)',
    'save.gradeAria': 'Select climb grade',
    'save.yourName': 'Your Climber Name',
    'save.yourNamePlaceholder': 'Optional setter credit',
    'save.betaLabel': 'Beta',
    'save.optional': '(optional)',
    'save.betaPlaceholder': 'Left sidepull, heel on lip…',
    'save.selfFaTitle': 'Mark as topped',
    'save.selfFaSub': 'Claim First Ascent (Self-FA) on publish',
    'save.gymTapeToggle': 'Physical gym tape circuit',
    'save.tapeColor': 'Tape Color',
    'save.tapeNumber': 'Tape Number',
    'save.tapeNumberPlaceholder': 'e.g. Green #6, Red 3G',
    'save.back': 'Back',
    'save.btnPublish': 'Publish Climb',
    'save.btnSave': 'Save Changes',
    'save.btnPublishing': 'Publishing…',
    'save.warnMissing': 'No {missing} hold tagged yet — you can still publish or tap Back to add one.',
    'save.creditAdmin': 'Editing as Admin · Original author credit ({author}) preserved',
    'save.creditLinked': 'Publishing to cloud as {name}',
    'save.creditAnon': 'Publishing as {name} · Link Google in Settings to sync across devices',
    'save.creditLocal': 'Saving locally as {name}',
    'save.creditDevice': 'Saved on device · Shareable via QR immediately',
    'save.defaultClimbName': '{grade} Climb',
    'save.summaryStart': '{n} Start',
    'save.summaryTop': '{n} Top',
    'save.tapeAria': '{color} tape',

    // Share / QR Modal
    'qr.titleShare': 'Share Climb',
    'qr.titlePublished': 'Climb Published',
    'qr.captionShare': 'Scan to open this climb directly on any phone.',
    'qr.captionPublished': 'Live on the wall — scan or share this link with your climbing partner.',
    'qr.aria': 'QR code',
    'qr.linkAria': 'Shareable link',
    'qr.copyAria': 'Copy link',
    'qr.copy': 'Copy',
    'qr.copied': 'Copied',
    'qr.copyFailed': 'Copy failed',
    'qr.nativeShare': 'Share to Friend',
    'qr.saveSvg': 'Save QR Image (SVG)',
    'qr.doneClimb': 'Done — Climb It',

    // Profile Modal
    'profile.title': 'Profile',
    'profile.tabsAria': 'Profile sections',
    'profile.tabLogbook': 'Logbook',
    'profile.tabSettings': 'Settings',
    'profile.guestName': 'Guest Climber',
    'profile.climberFallback': 'Climber',
    'profile.friendFallback': 'Friend',
    'profile.customize': 'Customize',
    'profile.customizeBadgeAria': 'Customize climber badge',
    'profile.statusAdmin': 'Google Synced · Admin',
    'profile.statusSynced': 'Google Synced',
    'profile.statusAnonCloud': 'Guest · Cloud Ready',
    'profile.statusLocal': 'Saved on device',
    'profile.statTopped': 'Topped',
    'profile.statZoned': 'Zoned',
    'profile.statBest': 'Best',
    'profile.statSet': 'Set',
    'profile.trophyAria': 'Filter collection by podium medal or flash',
    'profile.trophyFa': '★ {n} FA',
    'profile.trophy2nd': '2nd · {n}',
    'profile.trophy3rd': '3rd · {n}',
    'profile.trophyFlash': '⚡ {n} Flash{s}',
    'profile.progress': 'Progress',
    'profile.progressViewAria': 'Progress view',
    'profile.progressGrades': 'Grades',
    'profile.progressWalls': 'Walls',
    'profile.pyramidEmpty': 'Top or zone climbs to build your grade pyramid.',
    'profile.wallCovAria': '{wall}: {topped} of {total} topped',
    'profile.collection': 'Collection',
    'profile.colSortAria': 'Change collection sort order',
    'profile.colSortTitle': 'Sort collection',
    'profile.colSort.recent': 'Recent',
    'profile.colSort.hardest': 'Hardest',
    'profile.colSort.wall': 'Wall',
    'profile.colSort.podiums': 'Podiums',
    'profile.refresh': 'Refresh',
    'profile.colFilterAria': 'Filter collection',
    'profile.filterTop': 'Topped',
    'profile.filterPodium': 'Podiums',
    'profile.filterZone': 'Zoned',
    'profile.filterSet': 'Set',
    'profile.filterAll': 'All',
    'profile.activeFilterPrefix': 'Filtered to {parts}',
    'profile.clearFilter': 'Clear ×',
    'profile.searchPlaceholder': 'Filter by climb, wall, or setter…',
    'profile.searchAria': 'Search your collection',
    'profile.emptyDefault': 'Log a Zone or Top on any climb to start your personal collection.',
    'profile.emptySet': 'Tap + to set your first climb on any wall.',
    'profile.emptyFiltered': 'No climbs match your active filters.',
    'profile.exploreWalls': 'Explore Walls',
    'profile.backupTitle': 'Back up your guest logbook',
    'profile.backupSubDefault': 'Link Google to keep your sends on any phone',
    'profile.backupSubDetail': 'Carries over {summary} to any device',
    'profile.backupLink': 'Link',
    'profile.shareRowQrAria': 'Share {name} QR code',
    'profile.shareRowQrTitle': 'Share QR',

    // Settings Groups
    'settings.identity': 'Climber Identity',
    'settings.saved': 'Saved',
    'settings.namePlaceholder': 'Your climbing nickname',
    'settings.save': 'Save',
    'settings.badgeColor': 'Badge Color',
    'settings.badgeColorAria': 'Badge color',
    'settings.badgeIcon': 'Badge Icon',
    'settings.badgeIconAria': 'Badge icon',
    'settings.badgeColorOptAria': '{name} badge color',
    'settings.badgeIconOptAria': '{name} badge icon',
    'settings.useGooglePhoto': 'Use Google profile photo',
    'settings.identityNote': 'Shown on climbs you set, ascents lists, and First Ascents.',
    'settings.appearance': 'Appearance & Climbing',
    'settings.language': 'Language / 言語',
    'settings.languageAria': 'App language',
    'settings.theme': 'Theme',
    'settings.themeAria': 'Color theme',
    'settings.themeDark': 'Dark',
    'settings.themeLight': 'Light',
    'settings.themeSystem': 'System',
    'settings.gradeLabels': 'Grade Labels',
    'settings.gradeScaleAria': 'Grade display style',
    'settings.gradeJp': 'Kyū / Dan',
    'settings.gradeJpV': 'Kyū + V-Scale',
    'settings.spotlightTitle': 'Wall Spotlight',
    'settings.spotlightSub': 'Dim surrounding holds in Climb View',
    'settings.outlinesTitle': 'Browse Hold Outlines',
    'settings.outlinesSub': 'Show subtle hold masks while exploring',
    'settings.startWallTitle': 'Starting Wall',
    'settings.startWallSub': 'Default camera when opening without a QR',
    'settings.rememberLast': 'Remember Last',
    'settings.hapticsTitle': 'Haptic Feedback',
    'settings.hapticsSub': 'Subtle vibration on taps and sends',
    'settings.accountData': 'Account & Data',
    'settings.googleLinked': 'Google Linked',
    'settings.googleSyncedSub': 'Sends, profile & climbs synced across devices',
    'settings.syncNow': 'Sync Now',
    'settings.signOut': 'Sign Out',
    'settings.googleLinkDesc': 'Sync sends, custom climbs, and First Ascents across devices. Your guest log carries over.',
    'settings.linkGoogle': 'Link Google Account',
    'settings.exportJson': 'Export JSON',
    'settings.importBackup': 'Import Backup',
    'settings.resetCache': 'Reset Local Cache',
    'settings.gymTools': 'Gym Tools',
    'settings.qrPlacardsTitle': 'Gym Wall QR Placards',
    'settings.qrPlacardsSub': 'Print entrance & wall-specific signs',
    'settings.adminFold': 'Admin: Firebase & Seed Tools',
    'settings.seedCloudBtn': 'Seed Starter Climbs to Firestore',
    'settings.connect': 'Connect',
    'settings.disconnect': 'Disconnect',

    // Ascents / Leaderboard Modal
    'ascents.tabsAria': 'Leaderboard sections',
    'ascents.tabTops': 'Tops',
    'ascents.tabZones': 'Zones',
    'ascents.loading': 'Loading leaderboard…',
    'ascents.zeroTitle': 'First Ascent Open',
    'ascents.zeroNone': 'No summits logged yet. Top this climb to claim #1 FA.',
    'ascents.zeroAnon': '{tops} by anonymous guests — add a name to claim #1 FA.',
    'ascents.zeroStarter': 'Starter climbs stay local until published to Firestore.',
    'ascents.orderTitle': 'Order of Completion',
    'ascents.zonesKicker': 'Climbers working this problem',
    'ascents.zonesLoading': 'Loading zones…',
    'ascents.zonesEmpty': 'No named climbers have zoned this problem yet.',
    'ascents.anonMore': '+ {count} anonymous guest top{s}',
    'ascents.yourRank': 'Your Rank',
    'ascents.yourRankOf': 'of {total} · Your Rank',
    'ascents.jumpUp': 'Jump ↑',
    'ascents.claimPodiumSub': 'You topped this climb — add a nickname to claim your podium spot.',
    'ascents.claimBoardSub': 'You topped this climb — add a nickname to appear on the leaderboard.',
    'ascents.claimBtn': 'Claim Spot',
    'ascents.claimingBtn': 'Claiming…',
    'ascents.claimedToast': '{badge} claimed as {name}!',
    'ascents.claimedSpotLabel': 'Leaderboard spot',

    // Climber Mini-Profile Modal
    'climber.backAscents': 'Ascents',
    'climber.title': 'Climber',
    'climber.titleMe': 'Your Public Card',
    'climber.subOther': 'Gym Climber',
    'climber.subMe': 'How other climbers see you',
    'climber.subBest': 'Best {grade}',
    'climber.statTopped': 'Topped',
    'climber.statSet': 'Set',
    'climber.statFas': 'First Ascents',
    'climber.tabsAria': 'Climber activity',
    'climber.tabSets': 'Set Climbs',
    'climber.tabSends': 'Recent Sends',
    'climber.setsEmpty': 'No climbs set yet.',
    'climber.sendsLoading': 'Loading sends…',
    'climber.sendsEmpty': 'No public sends recorded yet.',

    // Gym QR Placards Modal
    'gymQr.backSettings': 'Settings',
    'gymQr.title': 'Wall QR Placards',
    'gymQr.sub': 'Print an entrance sign or wall-specific placards that open directly to that wall.',
    'gymQr.chooseWallAria': 'Choose QR target wall',
    'gymQr.urlAria': 'Gym QR URL',
    'gymQr.copyUrlAria': 'Copy URL',
    'gymQr.downloadSvg': 'Download Placard SVG',
    'gymQr.print': 'Print',
    'gymQr.placardLine1': 'Scan to browse climbs & log sends',
    'gymQr.placardLine2': 'Interactive 3D gym topo · No app install required',
    'gymQr.printTitle': 'Open Climb QR Placard',

    // Confirmation Dialogs
    'confirm.defaultTitle': 'Confirm Action',
    'confirm.defaultDesc': 'Are you sure?',
    'confirm.defaultOk': 'Confirm',
    'confirm.defaultCancel': 'Keep',
    'confirm.discardTitle': 'Discard draft?',
    'confirm.discardEditDesc': 'Discard your unsaved hold changes on this climb?',
    'confirm.discardNewDesc': 'You have {n} hold{s} placed. Discard your changes?',
    'confirm.discardOk': 'Discard',
    'confirm.discardCancel': 'Keep editing',
    'confirm.clearHoldsTitle': 'Clear all holds?',
    'confirm.clearHoldsDesc': 'Remove all {n} selected holds from this draft?',
    'confirm.clearOk': 'Clear',
    'confirm.keep': 'Keep',
    'confirm.deleteClimbTitle': 'Delete climb?',
    'confirm.deleteClimbDesc': '"{name}" will be permanently removed.',
    'confirm.deleteOk': 'Delete',
    'confirm.removePodiumTitle': 'Remove your {rank}?',
    'confirm.removePodiumDesc': 'Clearing your Top forfeits your {rank} podium spot on "{name}". Re-topping later records a new timestamp.',
    'confirm.removeTopTitle': 'Remove this Top?',
    'confirm.removeTopDesc': 'Clearing your Top on "{name}" removes your completion timestamp. Re-topping later resets your leaderboard position.',
    'confirm.removeTopOk': 'Remove Top',
    'confirm.keepTop': 'Keep Top',
    'confirm.resetCacheTitle': 'Reset local cache?',
    'confirm.resetCacheDesc': 'Clears local guest sends, cached climbs, and preferences on this browser. Linked Google cloud data stays safe.',
    'confirm.resetCacheOk': 'Reset Cache',
    'confirm.signOutTitle': 'Sign out of Google?',
    'confirm.signOutDesc': 'Clears your synced sends from this browser so a shared device starts fresh as Guest. Your cloud data stays safe.',
    'confirm.signOutOk': 'Sign Out',
    'confirm.staySignedIn': 'Stay Signed In',

    // Toasts & Announcements
    'toast.notificationsAria': 'Notifications',
    'toast.dismissAria': 'Dismiss notification',
    'toast.restoredDraft': 'Restored unsaved draft holds',
    'toast.alreadyTopped': 'Already topped — tap Topped to clear',
    'toast.topped': 'Topped {name}{badge}',
    'toast.toppedBadgeFa': ' · ★ First Ascent',
    'toast.toppedBadge2nd': ' · 2nd Ascent',
    'toast.toppedBadge3rd': ' · 3rd Ascent',
    'toast.actionClaim': 'Claim',
    'toast.actionAddName': 'Add Name',
    'toast.zoned': 'Zoned {name}',
    'toast.clearedAscent': 'Cleared ascent mark',
    'toast.flashOn': 'Tagged as Flash (1st try)',
    'toast.flashOff': 'Removed Flash tag',
    'toast.deletedClimb': 'Deleted "{name}"',
    'toast.nameSavedAnnounce': 'Display name saved as {name}',
    'toast.googleLinked': 'Linked Google ({name})',
    'toast.googleMerged': 'Signed in as {name} — guest sends merged',
    'toast.googleSignedIn': 'Signed in as {name}',
    'toast.googleDomainErr': 'Add this domain in Firebase Auth → Authorized domains',
    'toast.googleErr': 'Could not link Google account',
    'toast.exportedJson': 'Exported logbook backup (JSON)',
    'toast.invalidBackup': 'Not a valid Open Climb backup file.',
    'toast.importedBackup': 'Logbook backup imported',
    'toast.importFailed': 'Import failed: {msg}',
    'toast.cacheCleared': 'Local cache cleared',
    'toast.cloudNotReady': 'Cloud sync not ready yet',
    'toast.adminSeedReq': 'Sign in with an Admin email listed in Firestore /admins to seed official climbs',
    'toast.seededCount': 'Seeded {n} new starter climb{s} to Firestore',
    'toast.seededAllDone': 'All starter climbs are already live in Firestore',
    'toast.tapHoldFirst': 'Tap at least one hold on the wall first',
    'toast.permissionDenied': 'Permission denied — only the author or a backend Admin can edit this climb',
    'toast.updatedClimb': 'Updated "{name}"',
    'toast.openedShared': 'Opened "{name}" ({grade})',
    'toast.signedOut': 'Signed out — continuing as Guest',
    'toast.climbsSynced': 'Climbs synced',
    'toast.allowPopupsPrint': 'Allow popups to print placard, or download SVG',
    'toast.cloudConnected': 'Cloud connected',
    'toast.configSavedCheck': 'Config saved (check keys)',
    'toast.invalidJson': 'Invalid JSON: {msg}',
    'toast.disconnectedCloud': 'Disconnected cloud config',
    'toast.loadError': 'Load error: {msg}',
    'toast.langSwitched': 'Switched language to English',

    // Common
    'common.close': 'Close',
    'common.gym': 'Gym',
    'common.wall': 'Wall',

    // Language Welcome Dialog
    'langModal.title': '言語を選択 · Choose Language',
    'langModal.sub': 'あとからプロフィール設定でいつでも切り替えられます。',
    'langModal.subEn': 'You can switch anytime in Profile Settings.',

    // v13 Fixes & Core Polish
    'browse.resetFilters': 'Reset filters',
    'browse.searchPlaceholder': 'Search climb, setter, or tape…',
    'browse.searchToggleAria': 'Search climbs',
    'browse.searchShort': 'Search',
    'browse.filterExactBtn': 'Exact grade',
    'browse.filterFaOpen': '★ FA Open',
    'browse.filterProjects': 'Projects',
    'browse.filterTapeAll': 'All tapes',
    'browse.sort.rated': 'Top Rated',
    'climb.anonOthersCount': '+ {n} more tops',
    'climb.bookmarkAdd': 'Save to Projects',
    'climb.bookmarkSaved': 'Saved in Projects',
    'climb.officialBadge': 'Official',
    'save.nameRequired': 'Please enter a climb name',
    'save.defaultClimbTitle': '{grade} Climb',
    'save.betaUrlLabel': 'Beta Video URL (optional)',
    'save.betaUrlPlaceholder': 'Instagram / YouTube / X link',
    'save.betaUrlInvalid': 'Enter an https:// link from Instagram, YouTube, X, or TikTok',
    'setter.redo': 'Redo',
    'setter.heatmap': 'Heatmap',
    'setter.heatmapTitle': 'Visualize heavily used vs. untouched holds on this wall',
    'setter.holdLimitWarn': 'Maximum 45 holds per climb',
    'qr.tooLongFallback': 'Use Copy Link',
    'qr.ariaLabel': 'Scannable QR code',
    'toast.inAppBrowserGoogle': 'Google Sign-In is blocked inside {app}. Open this page in Safari or Chrome to link.',
    'toast.routeNotFound': 'Climb not found or was removed',
    'toast.syncOfflinePending': 'Saved on device — will retry sync when online',
    'toast.deleteFailed': 'Could not delete climb — check permissions or connection',
    'toast.projectAdded': 'Saved "{name}" to Projects',
    'toast.projectRemoved': 'Removed from Projects',
    'toast.webglRestored': '3D view restored',
    'toast.invalidConfig': 'Config must include valid apiKey and projectId',

    // Bucket A: Reverse Hold Lookup (IDEA-1) & Story Send Card (IDEA-2)
    'holdSearch.matches': 'Climbs using this hold ({n})',
    'holdSearch.empty': 'No climbs use this hold yet',
    'holdSearch.setWithHold': 'Set a climb with this hold',
    'holdSearch.closeAria': 'Close hold lookup',
    'card.tabQr': 'QR Link',
    'card.tabStory': 'Story Card',
    'card.ratioStory': 'Story (9:16)',
    'card.ratioPost': 'Post (4:5)',
    'card.downloadPng': 'Save Image (PNG)',
    'card.shareImage': 'Share Image',
    'card.savedToast': 'Saved climb card image',
    'card.stampFa': '★ FIRST ASCENT',
    'card.stampFlash': '⚡ FLASHED',
    'card.stampTop': '✓ TOPPED',
    'card.stampZone': '◆ ZONED',
    'card.stampOpen': '3D BOULDERING PROBLEM',
    'card.scanFooter': 'Scan to view in 3D',

    // Bucket B: Today's Session & Calendar (IDEA-6), Warm-Up (IDEA-7)
    'session.todayTitle': 'Today’s Session',
    'session.summary': '{tops} tops · {flashes} flashes · Max {best}',
    'session.summaryNoFlash': '{tops} tops · Max {best}',
    'session.shareBtn': 'Share Session',
    'progress.calendarTab': 'Calendar',
    'calendar.daysThisMonth': '{n} climbing days this month',
    'calendar.noSends': 'No tops logged this month yet',
    'calendar.weekdays': 'S,M,T,W,T,F,S',
    'explore.menuAria': 'Warm-up & random climb',
    'explore.chipShort': 'Explore',
    'explore.warmupBtn': 'Warm-Up',
    'explore.randomBtn': 'Random Unsent',
    'explore.warmupTitle': 'Build a Warm-Up Ladder',
    'explore.warmupSub': 'Pick your session target grade to queue 5 progressive climbs from gentler to steeper walls.',
    'explore.targetGrade': 'Target grade today',
    'explore.startWarmup': 'Start 5-Climb Warm-Up',
    'explore.warmupBanner': 'Warm-Up {idx}/{total}',
    'explore.warmupExit': 'End',
    'explore.randomEmpty': 'No unsent climbs match your current filter',
    'explore.randomToast': 'Picked "{name}"',

    // Bucket B: Quality Recommend, Felt Grade (IDEA-8) & Spoiler Beta / Height (IDEA-9)
    'feedback.toggleOpen': 'Rate climb, felt grade, or add beta',
    'feedback.toggleEdit': 'Edit your rating & beta',
    'feedback.recommend': 'Recommend',
    'feedback.recommended': 'Recommended',
    'feedback.feltGrade': 'Felt Grade',
    'feedback.feltKeep': 'Fair ({grade})',
    'feedback.soft': 'Soft',
    'feedback.fair': 'Fair',
    'feedback.hard': 'Hard',
    'feedback.consensus': 'Felt {grade}',
    'feedback.recommendCount': '★ {n}',
    'feedback.save': 'Save Feedback',
    'feedback.savedToast': 'Saved rating & beta',
    'beta.spoilerBtn': 'Show beta videos & tips (spoilers)',
    'beta.spoilerHide': 'Hide beta videos & tips',
    'beta.watchVideo': 'Watch video',
    'beta.tipLabel': '1-line beta tip (optional)',
    'beta.tipPlaceholder': 'e.g. Right heel hook, deadpoint to lip',
    'beta.videoLabel': 'Send video link (optional)',
    'beta.videoPlaceholder': 'Instagram / YouTube / X URL',
    'beta.empty': 'No beta videos or tips added yet',
    'beta.setterVideo': 'Setter beta video',
    'profile.heightLabel': 'Height (optional, helps height beta)',
    'profile.heightPlaceholder': 'e.g. 172',
    'profile.heightUnit': 'cm',
    'profile.heightDisplay': '{cm} cm',

    // Bucket D: Gym Pulse (IDEA-15), Mastery Badges & Crew Pins (IDEA-16)
    'pulse.btnAria': 'Recent gym activity',
    'pulse.btnTitle': 'Gym Pulse',
    'pulse.title': 'Gym Pulse',
    'pulse.sub': 'Latest sends, First Ascents, and newly set climbs',
    'pulse.empty': 'No recent gym activity yet',
    'pulse.topped': 'topped',
    'pulse.flashed': 'flashed',
    'pulse.fa': 'claimed ★ FA on',
    'pulse.newClimb': 'set a new climb',
    'pulse.refresh': 'Refresh',
    'badge.sectionTitle': 'Milestones',
    'badge.wallMaster': '{wall} Master',
    'badge.gradeMaster': '{grade} Sweep',
    'badge.faHunter': 'FA Hunter ({n})',
    'badge.popularSetter': 'Popular Setter ({n} sends)',
    'crew.sectionTitle': 'Pinned Crew',
    'crew.empty': 'Pin gym partners from any leaderboard or their profile QR.',
    'crew.pinBtn': 'Pin to Crew',
    'crew.pinnedBtn': 'In Your Crew',
    'crew.shareProfileAria': 'Share Profile QR',
    'crew.shareProfileTitle': 'Share Profile',
    'crew.shareProfileSub': 'Friends can scan this on the mats to view your sends and climbs.',
    'crew.pinnedToast': 'Pinned {name} to Crew',
    'crew.unpinnedToast': 'Removed from Crew',
    'crew.maxLimit': 'You can pin up to 15 crew members',

    // Admin Studio & Broken Hold Reports (IDEA-13)
    'report.menuBtn': 'Report hold / issue',
    'report.title': 'Report Hold or Climb Issue',
    'report.sub': 'Let gym staff know about spinning holds, damage, or tape issues.',
    'report.reasonLabel': 'Issue type',
    'report.reasonSpinning': 'Spinning hold',
    'report.reasonBroken': 'Cracked / broken hold',
    'report.reasonTape': 'Missing or peeling tape',
    'report.reasonHolds': 'Wrong holds mapped',
    'report.reasonOther': 'Other',
    'report.notePlaceholder': 'Quick note on which hold (optional)',
    'report.submit': 'Send Report to Staff',
    'report.submittedToast': 'Report sent to staff — thank you!',
    'admin.studioTitle': 'Admin Studio',
    'admin.officialToggle': 'Publish as Official Gym Climb',
    'admin.officialToggleSub': 'Adds Official badge and restricts edits to Admins',
    'admin.saveAndNext': 'Publish & Set Next',
    'admin.balanceBtn': 'Route Balance Matrix',
    'admin.balanceTitle': 'Wall × Grade Distribution',
    'admin.balanceSub': 'Review active climb coverage across walls and spot 0-send bottlenecks.',
    'admin.balanceZeroSends': 'Climbs with 0 tops ({n})',
    'admin.batchQrBtn': 'Batch QR & Tape Stickers',
    'admin.batchQrTitle': 'Batch QR Posters & Stickers',
    'admin.batchQrSub': 'Print Entrance + Walls A–F together, or a mini start-tape QR sticker sheet for current climbs.',
    'admin.batchQrAllWalls': 'Print Entrance + All Walls (A–F)',
    'admin.batchQrStickers': 'Print Mini QR Stickers (Filtered Climbs)',
    'admin.reportsBtn': 'Hold Reports Queue',
    'admin.reportsTitle': 'Hold & Climb Reports',
    'admin.reportsEmpty': 'No open reports right now.',
    'admin.reportResolve': 'Mark Resolved',
    'admin.reportReopen': 'Reopen',
    'admin.reportResolved': 'Resolved',
    'admin.reportOpen': 'Open',
    'admin.reportDelete': 'Delete',
    'admin.openCount': '{n} open',
  },
};

export function t(key, params = null) {
  const table = DICT[currentLang] || DICT.ja;
  let str = Object.hasOwn(table, key) ? table[key] : (DICT.en[key] ?? key);
  if (params && typeof str === 'string') {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return str;
}

// ============================================================================
// DOMAIN-SPECIFIC LOCALIZED HELPERS (Walls, Counters, Badges, Tapes, Seeds)
// ============================================================================
const WALL_LABELS_I18N = {
  ja: {
    overview: 'すべての壁',
    wall_A: 'A壁',
    wall_B: 'B壁',
    wall_C_left: 'B–C側面',
    wall_C: 'C壁',
    wall_D_left: 'D左面',
    wall_D: 'D壁',
    wall_D_right: 'D右面',
    wall_E: 'E壁',
    wall_F: 'F壁',
  },
  en: {
    overview: 'All Walls',
    wall_A: 'Wall A',
    wall_B: 'Wall B',
    wall_C_left: 'B–C Cheek',
    wall_C: 'Wall C',
    wall_D_left: 'D Left',
    wall_D: 'Wall D',
    wall_D_right: 'D Right',
    wall_E: 'Wall E',
    wall_F: 'Wall F',
  },
};

export function getWallLabel(key) {
  return WALL_LABELS_I18N[currentLang]?.[key] || WALL_LABELS_I18N.en[key] || t('common.wall');
}

export function getWallBarAllLabel() {
  return currentLang === 'ja' ? '全壁' : 'All';
}

export function formatHoldCount(n) {
  return currentLang === 'ja' ? `${n}ホールド` : `${n} hold${n === 1 ? '' : 's'}`;
}

export function formatTopCount(n, { lower = false } = {}) {
  if (currentLang === 'ja') return `${n}完登`;
  const word = lower ? 'top' : 'Top';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function formatSendCount(n) {
  if (currentLang === 'ja') return `${n}完登`;
  return `${n} send${n === 1 ? '' : 's'}`;
}

export function formatZoneCount(n, { lower = false } = {}) {
  if (currentLang === 'ja') return `${n}ゾーン`;
  const word = lower ? 'zone' : 'Zone';
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function formatClimbCount(n) {
  if (currentLang === 'ja') return `${n}課題`;
  return `${n} climb${n === 1 ? '' : 's'}`;
}

export function formatPodiumLabelLocalized(rank, { short = false } = {}) {
  if (rank === 1) return t(short ? 'podium.faShort' : 'podium.faFull');
  if (rank === 2) return t(short ? 'podium.2ndShort' : 'podium.2ndFull');
  if (rank === 3) return t(short ? 'podium.3rdShort' : 'podium.3rdFull');
  return '';
}

export function formatMedalFilterLabel(filterKey) {
  if (currentLang === 'ja') {
    const m = { fa: '★ 初登', '2nd': '2登目', '3rd': '3登目', flash: '⚡ 一撃' };
    return m[filterKey] || filterKey;
  }
  const m = { fa: '★ First Ascents', '2nd': '2nd Ascents', '3rd': '3rd Ascents', flash: '⚡ Flashed' };
  return m[filterKey] || filterKey;
}

export function formatRelativeTimeLocalized(ms, toEpochMsFn) {
  const epoch = typeof toEpochMsFn === 'function' ? toEpochMsFn(ms) : Number(ms || 0);
  if (!epoch) return '';
  const diff = Date.now() - epoch;
  if (currentLang === 'ja') {
    if (diff < 60_000) return 'たった今';
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)}分前`;
    if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}時間前`;
    const days = Math.floor(diff / 86400_000);
    if (days === 1) return '昨日';
    if (days < 14) return `${days}日前`;
    const dt = new Date(epoch);
    const sameYear = dt.getFullYear() === new Date().getFullYear();
    const fmtOpts = sameYear ? { month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short', day: 'numeric' };
    try {
      return new Intl.DateTimeFormat('ja-JP', fmtOpts).format(dt);
    } catch (_) {
      return dt.toLocaleDateString('ja-JP', fmtOpts);
    }
  }
  if (diff < 60_000) return 'Just now';
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  const days = Math.floor(diff / 86400_000);
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days}d ago`;
  const dt = new Date(epoch);
  const sameYear = dt.getFullYear() === new Date().getFullYear();
  const fmtOpts = sameYear ? { month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short', day: 'numeric' };
  try {
    return new Intl.DateTimeFormat('en-US', fmtOpts).format(dt);
  } catch (_) {
    return dt.toLocaleDateString('en-US', fmtOpts);
  }
}

const BADGE_COLOR_NAMES = {
  ja: {
    terracotta: 'テラコッタ',
    emerald: 'パイングリーン',
    indigo: 'コバルト',
    amber: 'オーカー',
    sky: 'スレートブルー',
    rose: 'クリムゾン',
    slate: 'バサルト',
  },
  en: {
    terracotta: 'Terracotta',
    emerald: 'Pine',
    indigo: 'Cobalt',
    amber: 'Ochre',
    sky: 'Slate Blue',
    rose: 'Crimson',
    slate: 'Basalt',
  },
};

export function getBadgeColorName(id) {
  return BADGE_COLOR_NAMES[currentLang]?.[id] || BADGE_COLOR_NAMES.en[id] || id;
}

const BADGE_ICON_NAMES = {
  ja: {
    initials: 'イニシャル',
    summit: 'サミット',
    hold: 'ホールド',
    carabiner: 'カラビナ',
    hand: 'チョークハンド',
    bolt: '一撃',
    star: '初登',
  },
  en: {
    initials: 'Initials',
    summit: 'Summit',
    hold: 'Hold',
    carabiner: 'Carabiner',
    hand: 'Chalk Hand',
    bolt: 'Flash',
    star: 'First Ascent',
  },
};

export function getBadgeIconName(id) {
  return BADGE_ICON_NAMES[currentLang]?.[id] || BADGE_ICON_NAMES.en[id] || id;
}

const TAPE_COLOR_NAMES = {
  ja: {
    green: '緑', blue: '青', yellow: '黄', orange: 'オレンジ',
    red: '赤', pink: 'ピンク', purple: '紫', white: '白', black: '黒',
  },
  en: {
    green: 'Green', blue: 'Blue', yellow: 'Yellow', orange: 'Orange',
    red: 'Red', pink: 'Pink', purple: 'Purple', white: 'White', black: 'Black',
  },
};

export function getTapeColorName(id) {
  return TAPE_COLOR_NAMES[currentLang]?.[id] || TAPE_COLOR_NAMES.en[id] || id;
}

// Fluent Japanese & English metadata for built-in starter (seed) climbs
const SEED_I18N = {
  seed_c_7q: {
    ja: {
      name: 'A壁 スラブ・ウォームアップ',
      notes: '垂直に近いA壁をガバで気持ちよく登るアップ課題。指定ホールドは手足自由。',
    },
    en: {
      name: 'Wall A Slab Warmup',
      notes: 'Clean jug ladder up vertical Wall A. All marked holds are hand & foot OK.',
    },
  },
  seed_c_4q: {
    ja: {
      name: 'E→F コーナーフロー',
      notes: 'E壁でセパレートスタート。コーナーをステミングで越えて垂直のF壁へ抜けます。',
    },
    en: {
      name: 'E → F Corner Flow',
      notes: 'Split start on Wall E, stem across the dihedral into vertical Wall F.',
    },
  },
  seed_c_2q: {
    ja: {
      name: 'B→C オーバーハング・ステップ',
      notes: 'B壁から抜け出し、B–C側面の緑ガバを経由して強傾斜のC壁へ乗り込む課題。',
    },
    en: {
      name: 'B → C Overhang Step',
      notes: 'Climb out of Wall B, grab the green jug on the B–C cheek, and pull onto steeper Wall C.',
    },
  },
  seed_c_1q: {
    ja: {
      name: 'D壁 プロウ・リップ越え',
      notes: '強傾斜プロウからリップを越えて上部D壁へ引き上げる一本。高めのヒールフックが有効。',
    },
    en: {
      name: 'D-Prow Lip Break',
      notes: 'Steep prow pull over the lip onto overhanging headwall D. High heel hook helps.',
    },
  },
  seed_c_shodan: {
    ja: {
      name: 'プロウ・ルーフダイレクト',
      notes: '低い位置からのコンプレッションスタート。中央のピンチを直上して高いトップへ。',
    },
    en: {
      name: 'Prow Roof Direct',
      notes: 'Compression start low on the prow straight through the center pinches to the high top.',
    },
  },
  seed_g_6q: {
    ja: {
      name: '緑 #6・D左サーキット',
      tapeLabel: '緑 #6',
      notes: 'D左面の緑テープ「6 / 6G」課題。手足ともに緑テープ指定ホールドを使用。',
    },
    en: {
      name: 'Green #6 · D-Left Circuit',
      tapeLabel: 'Green #6',
      notes: 'Marked with green "6 / 6G" tape on the D-Left cheek. Hands & feet follow green tape.',
    },
  },
  seed_g_5q: {
    ja: {
      name: '青 #5・F壁ボリューム',
      tapeLabel: '青 #5',
      notes: 'F壁下部ボリュームから紫スフィアへつなぐ「5S」青・緑テープ課題。',
    },
    en: {
      name: 'Blue #5 · Wall F Volumes',
      tapeLabel: 'Blue #5',
      notes: 'Marked with "5S" blue/green tape on Wall F lower volumes up to the purple sphere.',
    },
  },
  seed_g_3q: {
    ja: {
      name: '赤 #3・D右キューブ',
      tapeLabel: '赤 #3',
      notes: '青いスパイクとD右面ウイングを繋ぐ赤テープ「3 / 3G」課題。',
    },
    en: {
      name: 'Red #3 · D-Right Cube',
      tapeLabel: 'Red #3',
      notes: 'Marked with red "3 / 3G" tape climbing across the blue spike & D-Right wing.',
    },
  },
};

export function getLocalizedSeedMeta(seedId) {
  const entry = SEED_I18N[seedId];
  if (!entry) return null;
  return entry[currentLang] || entry.en;
}

/**
 * Instant zero-reload declarative DOM translator for all static elements in index.html.
 */
export function translateStaticDom() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang;
  document.title = t('doc.title');

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  }
  for (const el of document.querySelectorAll('[data-i18n-aria]')) {
    const key = el.getAttribute('data-i18n-aria');
    if (key) el.setAttribute('aria-label', t(key));
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  }
}
