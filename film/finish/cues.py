"""Words on screen. Times are film time (seconds from the single light); a cut may start anywhere in the loop.
slot: "low" sits under the picture's circle, "top" above it, "sky" is a column written down the left of the night. A space in the Chinese line is a breath, not a character.
A sixth value enlarges the opening line on phones, where it has one second to stop a thumb."""

SPLITS = [1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.6, 5.2]          # the eight divisions, one grain becoming eight
COUNT_IN, COUNT_OUT = 0.25, 8.35

STORY = [
    (8.75, 10.75, "low", "然后 我打开引力", "Then I turned on gravity"),
    (11.2, 14.2, "low", "让它们自己 找到彼此", "and let them find each other."),
    (21.6, 24.5, "sky", "落成星河", "They fell into a galaxy,"),
    (29.6, 32.2, "sky", "涌成海", "rose as a sea,"),
    (34.7, 37.0, "sky", "跃成鲸", "leapt as a whale,"),
    (42.2, 45.0, "sky", "立成山", "stood as mountains,"),
    (57.6, 60.5, "sky", "开成花", "broke into blossom."),
]

CUTS = {
    # The director's cut: one light, a question, and the eye as the answer.
    "A": dict(start=0.0, cues=[
        (0.15, 3.3, "top", "你的屏幕|能显示多少种颜色？", "How many colours can your screen show?"),
        (5.9, 8.35, "top", "一种颜色 一粒光", "One grain of light for each."),
        *STORY,
        (61.8, 65.0, "sky", "一粒没有多|一粒没有少", "Not one grain added.|Not one lost."),
        (67.1, 70.0, "low", "最后 成为你的眼睛", "And at last they became your eye."),
        (73.7, 76.0, "low", "和其光 同其尘", "SAME DUST"),
    ]),
    # The phone cut: the same take entered at the closed eye, so the first second is an eye opening.
    "B": dict(start=65.7, cues=[
        (66.15, 69.2, "low", "这只眼睛里|有 16,777,216 粒光", "16,777,216 grains of light in one eye.", 1.20),
        (69.5, 72.1, "low", "每一粒 是一种颜色", "Every grain is a different colour."),
        (73.6, 75.5, "low", "和其光 同其尘", "SAME DUST"),
        (75.9, 78.5, "low", "它们 来自同一束光", "They all came from one light."),
        (5.9, 8.35, "top", "你的屏幕能显示的|每一种颜色", "Every colour your screen can show."),
        *STORY,
        (61.8, 64.6, "sky", "一粒没有多|一粒没有少", "Not one grain added.|Not one lost."),
    ]),
    # The maker's cut: the same entrance, and the words say how it was made.
    "C": dict(start=65.7, cues=[
        (66.15, 69.2, "low", "这只眼睛|不是拍的 也不是画的", "Not filmed. Not painted.", 1.24),
        (69.5, 72.1, "low", "是 AI 写代码|一粒一粒算出来的", "An AI wrote the code that placed every grain.", 1.12),
        (73.6, 75.5, "low", "和其光 同其尘", "SAME DUST"),
        (75.9, 78.5, "low", "从一粒光 重新开始", "Start again, from a single grain."),
        (5.9, 8.35, "top", "你的屏幕能显示的|每一种颜色", "Every colour your screen can show."),
        *STORY,
        (61.8, 64.6, "sky", "一粒没有多|一粒没有少", "Not one grain added.|Not one lost."),
    ]),
}
