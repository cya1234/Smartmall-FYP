"""Build the "how to report to the supervisor" document.

Not a progress report and not a question bank: this is about how to *say* the work out
loud — the opening line, the five-minute structure, the sentences that work, and the
sentences that get you caught.

    .venv\\Scripts\\python.exe tools/build_reporting_guide.py
"""
import os
import sys

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT_DIR = os.path.join(ROOT, "reports")

ACCENT = RGBColor(0x1F, 0x4E, 0x79)
GREY = RGBColor(0x77, 0x77, 0x77)
GOOD = RGBColor(0x1E, 0x7A, 0x3C)
BAD = RGBColor(0xB0, 0x3A, 0x2B)


def h1(doc, t):
    for r in doc.add_heading(t, level=1).runs:
        r.font.color.rgb = ACCENT


def h2(doc, t):
    for r in doc.add_heading(t, level=2).runs:
        r.font.color.rgb = ACCENT


def body(doc, t, size=10.5, bold=False, color=None):
    p = doc.add_paragraph()
    r = p.add_run(t)
    r.font.size = Pt(size)
    r.bold = bold
    if color:
        r.font.color.rgb = color
    return p


def bullet(doc, t):
    for r in doc.add_paragraph(t, style="List Bullet").runs:
        r.font.size = Pt(10.5)


def script(doc, t):
    """A line the student can read out loud."""
    p = doc.add_paragraph()
    r = p.add_run("「" + t + "」")
    r.font.size = Pt(11)
    r.bold = True
    r.font.color.rgb = ACCENT
    p.paragraph_format.left_indent = Pt(14)
    p.paragraph_format.space_after = Pt(8)


def table(doc, headers, rows, good_bad=False):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Light Grid Accent 1"
    for i, htext in enumerate(headers):
        c = t.rows[0].cells[i]
        c.text = ""
        run = c.paragraphs[0].add_run(str(htext))
        run.bold = True
        run.font.size = Pt(9.5)
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            run = cells[i].paragraphs[0].add_run(str(v))
            run.font.size = Pt(9.5)
            if good_bad and i == 1:
                run.font.color.rgb = BAD
            if good_bad and i == 2:
                run.font.color.rgb = GOOD


def build():
    doc = Document()
    st = doc.styles["Normal"]
    st.font.name = "Calibri"
    st.font.size = Pt(10.5)

    title = doc.add_heading("向老師報告：怎麼說你做了甚麼", level=0)
    for r in title.runs:
        r.font.color.rgb = ACCENT
    p = doc.add_paragraph()
    r = p.add_run("這份文件不是進度報告，而是「講話的稿」。每個方框裡面的句子都可以直接照讀。")
    r.font.size = Pt(10.5)
    r.font.color.rgb = GREY

    # ------------------------------------------------------------ 一
    h1(doc, "一、先搞清楚老師其實想聽三件事")
    body(doc, "老師的時間有限，他要聽的只有三件事 —— 所以你的報告也只需要這三件：")
    table(doc, ["老師想知", "你要準備", "時間"], [
        ["有沒有進度", "這週做了甚麼（最多三點）", "2 分鐘"],
        ["怎麼做到的", "一個具體做法 + 一個數字", "2 分鐘"],
        ["下一步 / 要不要他決定", "下一步計劃 + 需要他決定的事", "1 分鐘"],
    ])
    body(doc, "其餘的東西（用了甚麼模型、寫了多少行程式）他問才講，不要一開始就倒出來。")

    # ------------------------------------------------------------ 二
    h1(doc, "二、五分鐘口頭報告的標準結構")
    body(doc, "照這個順序講，五次裡面四次都合用：")

    h2(doc, "① 開場：一句話講現況（30 秒）")
    script(doc, "這個專題是把購物網站拆成「普通網頁」和「AI 服務」兩層，"
                "證明 AI 掛掉時網站仍然可以運作。目前四個 AI 服務都完成，"
                "有 265 項自動測試，這一週主要做了基準測試和數據分析。")

    h2(doc, "② 本週做了甚麼：最多三點（2 分鐘）")
    body(doc, "先講「解決了甚麼問題」，不要先講「用了甚麼技術」。")
    script(doc, "這週做三件事：一，完成老師要求的基準比較；"
                "二，發現我們原本的推薦加權方式有問題並修正；"
                "三，把分析結果做成簡報三頁。")
    body(doc, "如果時間不夠，只講一點也可以 —— 但要講完整：問題 → 做法 → 結果。")

    h2(doc, "③ 怎麼做到的 + 一個數字（2 分鐘）")
    script(doc, "基準測試是這樣做的：用 300 個模擬用戶，每個用戶有一個隱藏喜好，"
                "模擬問卷答案（有噪音），再看推薦排序跟真實喜好的吻合度。"
                "結果個人化是 0.694，最好的傳統做法是 0.620。")
    body(doc, "一個數字就夠。不要一次報十個數字，老師記不住，而且會挑其中一個追問。")

    h2(doc, "④ 遇到的問題 + 怎麼解決（1 分鐘）")
    script(doc, "過程中發現我們的加權方式有問題：所有屬性等權重，"
                "結果「場合」答錯和「分類」答錯扣一樣多分。"
                "改成重要性加權之後，同樣十題由 0.628 升到 0.694。")

    h2(doc, "⑤ 下一步 + 需要老師決定的事（30 秒）")
    script(doc, "下一步是收真實用戶數據，目標 15 至 20 位同學、每組 30 次瀏覽。"
                "想問老師的是：如果真實差距比預期小，樣本不夠，"
                "報告裡應該講「方向一致」還是「未達顯著」？")

    # ------------------------------------------------------------ 三
    h1(doc, "三、按老師上次的三項要求逐項報告")
    body(doc, "老師上次給了三個方向，所以報告時直接對應，他會覺得你有跟進。")

    h2(doc, "要求一：Proof of Concept")
    script(doc, "PoC 有四項可以示範：二十個功能頁面、四個獨立 AI 服務、"
                "265 項自動測試全過，最重要的一項是 —— 我把四個 AI 服務全部關掉，"
                "網站仍然可以完整逛完、加購、下單。")
    body(doc, "如果有電腦在場，這一句之後直接示範最好。示範時間 60 秒：")
    bullet(doc, "開網站 → 逛一圈 → 加購 → 下單（證明主流程不依賴 AI）")
    bullet(doc, "開試穿頁 → 選一個範例人物 → 試穿（證明 AI 真的在跑，約 20 秒）")

    h2(doc, "要求二：Benchmark 與 baseline 比較")
    script(doc, "跟淘寶直接比做不到，因為它沒有公開的推薦 API，"
                "而且商品、價格、用戶完全不同，差異無法歸因於演算法。"
                "所以用標準基線：隨機、銷量、評分、規則式篩選。"
                "個人化 0.694，最好的基線 0.620。")
    body(doc, "如果老師問「為甚麼不跟淘寶比」，這句照讀就可以，但語氣要平，"
              "不要聽起來像在拒絕他的建議。")

    h2(doc, "要求三：數據分析放進中期簡報")
    script(doc, "分析做成三頁放進簡報：基準比較、十題還是二十題、輪盤的成本分析。"
                "最重要的一個結論是十題就夠 —— 五題到十題每題效率是十題到二十題的 2.7 倍。")

    # ------------------------------------------------------------ 四
    h1(doc, "四、好的講法 vs 不好的講法")
    body(doc, "同一個事實，換一句話講，老師的觀感差很遠。")
    table(doc, ["情況", "不要這樣說", "改成這樣說"], [
        ["介紹專題", "我做了一個 AI 購物網站",
         "我把網站拆成兩層，證明 AI 掛掉時主流程仍然可用"],
        ["講進度", "我做了很多功能",
         "20 個頁面、4 個 AI 服務、265 項測試"],
        ["講 AI", "我用了 CLIP 和 Prophet",
         "以圖搜尋一開始中文只有 17% 準確率，加翻譯層後是 100%"],
        ["講弱點", "還沒有數據",
         "框架完成，正在收數據，還差 30 位受測者"],
        ["講未完成", "還在研究中",
         "這週完成了基準測試，下週會完成真人數據收集"],
        ["被問倒", "這個我還沒想過",
         "這部分我還沒做，但我預計的做法是…（講一個具體做法）"],
        ["講測試", "我有寫測試",
         "測試抓過一個 bug：首頁整頁空白，因為少了一個 import"],
    ], good_bad=True)

    # ------------------------------------------------------------ 五
    h1(doc, "五、怎麼講弱點才不顯得沒做事")
    body(doc, "老師一定會問「有甚麼不足」。最差的答法是「沒有」，第二差是「時間不夠」。"
              "正確的結構是三步：承認 → 說明原因 → 說出補救方法。")
    body(doc, "三個可以直接用的句式：")
    script(doc, "技術上完成度不低，但用戶研究是空的 —— 到現在為止真實受測者是零位。"
                "這是下一階段唯一該做的事，而且我已經準備好工具。")
    script(doc, "這個數字來自模擬用戶，能支撐「機制有效」，但支撐不了「用戶會買」。"
                "真人數據要另外收，大概需要兩星期。")
    script(doc, "這一項我判斷不值得做，因為成本高於收益 —— 如果老師覺得應該做，我可以調整。")
    body(doc, "第三句很好用：它顯示你有判斷力，同時把決定權交回老師。")

    # ------------------------------------------------------------ 六
    h1(doc, "六、見老師前要準備的四樣東西")

    h2(doc, "1. 一個可以打開的連結")
    body(doc, "如果老師想即時看：")
    bullet(doc, "同一個 Wi-Fi：http://192.168.0.190:3000（用 ipconfig 確認 IP）")
    bullet(doc, "任何地方：http://100.103.164.46:3000（Tailscale，兩邊都要裝）")
    body(doc, "記得先開服務：雙擊 start-with-ai.bat，等 40 秒。")

    h2(doc, "2. 三份文件（在 Google Drive）")
    table(doc, ["文件", "甚麼時候用"], [
        ["中期分析：PoC、基準比較與數據分析", "老師要看數據時"],
        ["簡報3 - 中期進度報告（18 頁）", "正式匯報時"],
        ["答辯準備：老師可能會問的問題", "自己準備，不用給老師看"],
    ])

    h2(doc, "3. 一張數字卡（背下來）")
    body(doc, "老師隨時可能問「多少」。以下五個記住就夠：")
    table(doc, ["項目", "數字"], [
        ["功能頁面", "20 個"],
        ["商品", "52 件"],
        ["自動化測試", "265 項"],
        ["基準比較（NDCG@5）", "個人化 0.694 / 最佳基線 0.620"],
        ["A/B 實驗真實受測者", "0 位（要主動講）"],
    ])

    h2(doc, "4. 三個問題（反過來問老師）")
    body(doc, "報告完之後主動問，會顯得你有想清楚：")
    bullet(doc, "如果真實差距比預期小、樣本不夠，報告應該寫「方向一致」還是「未達顯著」？")
    bullet(doc, "輪盤的優惠券成本應該當作行銷費用，還是算在毛利裡面？")
    bullet(doc, "下一階段應該先收數據，還是先補功能？")

    # ------------------------------------------------------------ 七
    h1(doc, "七、如果只有三分鐘")
    body(doc, "有些時候老師只有三分鐘。這時候只講這三句，然後停：")
    script(doc, "一，老師要求的基準比較完成了：個人化 0.694，最好的傳統做法 0.620。")
    script(doc, "二，過程中發現我們原本的加權方式浪費了問卷資料，已經修正。")
    script(doc, "三，下一步是收真人數據，目標 15 至 20 位同學。想問老師一個問題：…")
    body(doc, "三分鐘版本最重要的是最後那個問題 —— 它讓對話繼續，而不是你講完就被打發走。")

    # ------------------------------------------------------------ 八
    h1(doc, "八、最後：三句不要說的話")
    table(doc, ["不要說", "為甚麼"], [
        ["「我覺得還不錯」", "沒有數字，等於沒說。改成「0.694，比基線高 0.074」"],
        ["「這個很簡單」", "貶低自己的工作，老師會當真。改成「這部分已完成」"],
        ["「應該可以」", "不確定就說不確定，但要說「我會用甚麼方法確認」"],
    ])

    doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("拿去用，見老師前讀一次就好。")
    r.font.size = Pt(9)
    r.font.color.rgb = GREY

    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, "向老師報告：怎麼說你做了甚麼.docx")
    doc.save(path)
    return path


if __name__ == "__main__":
    out = build()
    print(f"  saved: {out}")
    print(f"  size : {os.path.getsize(out) / 1024:.0f} KB")
    sys.exit(0)
