# TimeTaskDeck

## 概要
TimeTaskDeckは、マルチタスクや頻繁な割り込み作業が発生する環境で働く人のためのタスク・時間管理アプリケーションです。単なるTODOアプリではなく、実際の作業フローに寄り添った設計になっています。

以下にデプロイされています。<br>
https://time-task-deck.netlify.app/

※ データは IndexedDB に保存するため、サーバー等には送信されずローカル環境のみで動作します。

## 目的
常に多数のタスクを抱え、急な割り込み作業が発生する状況において、以下の課題を解決することを目的としています。
- **スムーズな復帰**: 割り込み作業が発生したあとでも、迷うことなく元のタスクに復帰できるようにする
- **作業の可視化**: 「今日、何を、どれくらいの時間作業したか」を正確に記録し、簡単に振り返ることができるようにする
- **タスクの退避と再開**: 溢れてしまったタスクを忘れないようバックログに記録し、適切なタイミングで再開できるようにする
- **ルーチンの管理**: 定期的に実行する作業をあらかじめ定義し、実施漏れを防ぐ

## 主な機能
- **タスクのスタックと割り込み管理**: 実行中のタスクを保持したまま、割り込みタスクを上に積む（スタックする）ことで、作業の切り替えと元のタスクへの復帰を容易にします。
- **作業時間の自動計測と振り返り (Timelog)**: タスクごとの作業時間を計測し、完了したタスクの履歴やアクティビティログとして振り返ることが可能です。
- **マルチバックログ管理と取捨選択**: 消化しきれないタスクはバックログに記録。複数のバックログカテゴリを作成でき、グローバルなテーブルビュー機能を使って溜まったバックログを俯瞰し、整理や取捨選択が可能です。
- **定期タスク機能**: 繰り返し行う作業を定義し、日々のスケジュールに合わせて実施状況を管理します。
- **タスクのカラーリング**: タスクに色を付けて視覚的に分類。色の意味（名前）はユーザー自身でカスタマイズ可能です。

## 画面構成
- コントロールパネル (`DraggablePanel` id: `control-panel`): タスクの開始や各種機能へのアクセスを行う中心的なパネル
    - **タスクの開始**: `TaskInput` （テキスト入力と開始ボタン）
    - **バックログの追加**: `addBacklogCategory`（新しい `BacklogPanel` の作成）
    - **タスクテーブルの表示**: `TaskTableView` 全てのタスクを一覧表示し、編集や並べ替えが可能
    - **アクティビティログの表示**: `TaskLogModal` タスクごとの作業時間をまとめた一覧。完了したタスクの履歴やアクティビティログとして1日の作業を振り返るのに使用
    - **設定の表示**: `SettingsDialog`
- カレントタスク (`TaskTimer`, `TaskStack`): 現在実行中のタスクと一時的にスタックに積んだ背面に並んだタスクの一覧
- 完了タスクデッキ (`HistoryView`): 完了したタスクを表示
- 定期タスクデッキ (`RecurringTasks`)：定期的に繰り返し実行するタスクを定義した一覧
- バックログデッキ (`BacklogPanel`): バックログに記録されたタスクを表示。バックログ一覧はカテゴリごとに複数作成できる
- デッキバー: 画面下部に配置されたフローティングバー。縮小されたバックログデッキ、定期タスクデッキ（`RecurringTasks`）、完了タスクデッキ（`HistoryView`）をアイコンとして保持し、ワンクリックで展開可能

## TODO
- 結果の記録を IndexedDB に保存し続けるので、データの肥大化対策と容量を超えたときの運用手順を決める必要がある。


---

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Windows ローカル通知エージェント（サンプル）

ブラウザー通知が利用できない場合、Windows PowerShell のサンプルエージェントが予定を監視し、時刻になったらWindowsの通知領域にバルーン通知を表示します。標準トースト通知ではありません。PowerShell はWindowsに付属しているものを使い、追加モジュールや.NET SDKは不要です。

1. Windows PowerShell を開き、以下のスクリプトを貼り付けて起動します。起動中は PowerShell のウィンドウを閉じないでください。
2. TimeTaskDeck の Settings → Notifications で「ローカル通知エージェント（Windows）」を選び、「接続テスト」を押します。
3. タスク通知を使う間、エージェントを起動しておきます。アプリ起動時と予定変更時に予定一覧が同期されます。

```powershell
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$allowedOrigins = @(
    'https://time-task-deck.netlify.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
)
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 8765)
$listener.Start()
$notifyIcon = [System.Windows.Forms.NotifyIcon]::new()
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
$notifyIcon.Visible = $true
$notifyIcon.Text = 'TimeTaskDeck notification agent'
$taskDeckUrl = 'https://time-task-deck.netlify.app/'
$script:pendingTaskStarts = [System.Collections.Generic.Queue[string]]::new()
$script:currentNotificationTaskId = $null
$notifyIcon.add_BalloonTipClicked({
    if ($script:currentNotificationTaskId) {
        $script:pendingTaskStarts.Enqueue($script:currentNotificationTaskId)
    }
})
function Show-TimeTaskNotification($title, $body, $taskId = $null) {
    $script:currentNotificationTaskId = $taskId
    $notifyIcon.ShowBalloonTip(5000, $title, "$taskDeckUrl`n$body", [System.Windows.Forms.ToolTipIcon]::Info)
}
$scheduledTasks = @()
$missedTaskWindowMinutes = 0
$notifiedOccurrences = @{}
Write-Host 'Listening on http://127.0.0.1:8765. Press Ctrl+C to stop.'

try {
    while ($true) {
        if ($listener.Pending()) {
            $client = $listener.AcceptTcpClient()
            try {
                $stream = $client.GetStream()
                $headerBytes = New-Object 'System.Collections.Generic.List[byte]'
                while ($headerBytes.Count -lt 16384) {
                    $value = $stream.ReadByte()
                    if ($value -lt 0) { break }
                    $headerBytes.Add([byte]$value)
                    $count = $headerBytes.Count
                    if ($count -ge 4 -and $headerBytes[$count - 4] -eq 13 -and $headerBytes[$count - 3] -eq 10 -and
                        $headerBytes[$count - 2] -eq 13 -and $headerBytes[$count - 1] -eq 10) { break }
                }
                $lines = [System.Text.Encoding]::ASCII.GetString($headerBytes.ToArray()) -split "`r`n"
                $request = $lines[0] -split ' '
                $headers = @{}
                foreach ($line in $lines | Select-Object -Skip 1) {
                    if ($line -match '^([^:]+):\s*(.*)$') { $headers[$matches[1].ToLowerInvariant()] = $matches[2] }
                }
                $origin = $headers['origin']
                $allowOrigin = if ($allowedOrigins -contains $origin) { $origin } else { 'null' }
                $status = '200 OK'
                $responseBody = '{"ok":true}'

                if ($request[0] -eq 'OPTIONS' -and $allowOrigin -ne 'null') {
                    $status = '204 No Content'
                    $responseBody = ''
                } elseif ($request[0] -eq 'GET' -and $request[1] -eq '/command' -and $allowOrigin -ne 'null') {
                    if ($script:pendingTaskStarts.Count -gt 0) {
                        $taskId = $script:pendingTaskStarts.Dequeue()
                        $responseBody = ConvertTo-Json -Compress @{ taskId = $taskId }
                    } else {
                        $responseBody = '{}'
                    }
                } elseif ($request[0] -eq 'POST' -and $allowOrigin -ne 'null') {
                    $length = 0
                    if ($headers.ContainsKey('content-length')) { [void][int]::TryParse($headers['content-length'], [ref]$length) }
                    if ($length -le 0 -or $length -gt 1048576) { throw 'Invalid request body size.' }
                    $bodyBytes = New-Object byte[] $length
                    $offset = 0
                    while ($offset -lt $length) {
                        $read = $stream.Read($bodyBytes, $offset, $length - $offset)
                        if ($read -le 0) { break }
                        $offset += $read
                    }
                    $message = [System.Text.Encoding]::UTF8.GetString($bodyBytes, 0, $offset) | ConvertFrom-Json
                    if ($request[1] -eq '/schedule') {
                        $scheduledTasks = @($message.tasks | Where-Object { $_.id -and $_.scheduledTime })
                        $missedTaskWindowMinutes = [Math]::Max(0, [int]$message.missedTaskWindowMinutes)
                        Write-Host "Updated schedule snapshot: $($scheduledTasks.Count) task(s)."
                    } elseif ($request[1] -eq '/notify') {
                        Show-TimeTaskNotification ([string]$message.title) ([string]$message.body)
                    } else {
                        $status = '404 Not Found'
                        $responseBody = '{"ok":false}'
                    }
                } else {
                    $status = '403 Forbidden'
                    $responseBody = '{"ok":false}'
                }

                $cors = "Access-Control-Allow-Origin: $allowOrigin`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`nAccess-Control-Allow-Headers: content-type`r`nAccess-Control-Allow-Private-Network: true`r`nVary: Origin`r`n"
                $bodyOut = [System.Text.Encoding]::UTF8.GetBytes($responseBody)
                $headOut = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $status`r`n$cors`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($bodyOut.Length)`r`nConnection: close`r`n`r`n")
                $stream.Write($headOut, 0, $headOut.Length)
                if ($bodyOut.Length -gt 0) { $stream.Write($bodyOut, 0, $bodyOut.Length) }
            } catch {
                Write-Warning $_
            } finally {
                $client.Close()
            }
        }

        $now = Get-Date
        $dateText = $now.ToString('yyyy-MM-dd')
        foreach ($task in $scheduledTasks) {
            if ($task.scheduledDate -ne $dateText) { continue }
            $due = [DateTime]::ParseExact("$($task.scheduledDate) $($task.scheduledTime)", 'yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture)
            $ageMinutes = ($now - $due).TotalMinutes
            if ($ageMinutes -lt 0 -or $ageMinutes -ge ($missedTaskWindowMinutes + 1)) { continue }
            $occurrence = "$($task.id)|$($task.logicalDate)|$($task.scheduledTime)"
            if ($notifiedOccurrences.ContainsKey($occurrence)) { continue }
            Show-TimeTaskNotification ([string]$task.name) '通知をクリックすると、このタスクを開始します。' ([string]$task.id)
            $notifiedOccurrences[$occurrence] = $true
        }
        Start-Sleep -Milliseconds 500
        [System.Windows.Forms.Application]::DoEvents()
    }
} finally {
    $notifyIcon.Dispose()
    $listener.Stop()
}
```

通知バルーンをクリックすると、エージェントが対象タスクの ID をキューに入れます。アプリが開いている間は1秒ごとに `/command` を確認し、指示を受け取ったタブで対象タスクを開始します。そのため、通知クリックでブラウザーのタブは開きません。クリック時にアプリが閉じていた場合は、指示はエージェントが終了するまでメモリ上に保留され、次にアプリを開いたときに処理されます。起動時や予定変更時に、TimeTaskDeckは **Day Start Hourで定義される当日分だけ** を `/schedule` へ送ります。曜日指定もその論理日の曜日で判定します。日付をまたぐ時刻は、当日の時間帯内にある実際のカレンダー日時へ変換して渡します。同じタスクの同じ論理日・時刻の通知は、エージェントが二重表示しません。エージェントが稼働している間はブラウザーを閉じても同期済み予定を監視します。ブラウザーを閉じている間に行った変更は、次回起動時に同期されます。タスクの自動開始はブラウザーを開いている間だけ実行されます。ログイン時の自動起動は行いません。`NotifyIcon.ShowBalloonTip` による表示はWindowsの通知領域の設定に従います。
