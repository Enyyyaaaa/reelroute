export type SpecialTagTone = "seasonal" | "limited" | "queue" | "time";

export interface SpecialTag {
  label: string;
  tone: SpecialTagTone;
}

export interface ParsedPlaceSummary {
  tags: SpecialTag[];
  bullets: string[];
}

const SPECIAL_PATTERNS: Array<{
  regex: RegExp;
  label: (match: RegExpMatchArray) => string;
  tone: SpecialTagTone;
}> = [
  {
    regex: /([春夏秋冬]季限定|季節限定|期間限定|假日限定|週末限定|平日限定)/,
    label: (m) => m[1],
    tone: "seasonal",
  },
  {
    regex: /(每日限量|每天限量|限量製作|數量有限|限量供應|限量)/,
    label: () => "每日限量",
    tone: "limited",
  },
  {
    regex: /(賣完為止|售完為止|完售即止)/,
    label: () => "賣完為止",
    tone: "limited",
  },
  {
    regex: /(領號碼牌|抽號碼牌)/,
    label: () => "需領號碼牌",
    tone: "queue",
  },
  {
    regex: /(提早排隊|建議提早|需排隊|大排長龍)/,
    label: () => "建議提早排隊",
    tone: "queue",
  },
  {
    regex: /(建議先訂位|需先訂位|預約制|完全預約制|提前預約|需預約)/,
    label: (m) => (m[1].includes("預約制") ? "預約制" : "建議先訂位"),
    tone: "queue",
  },
  {
    regex: /(僅賣晚上|宵夜限定|深夜限定|早餐限定|早午餐限定|僅營業[早午晚夜\d~～\-時點]+|只賣[早午晚夜\d~～\-小時]+)/,
    label: (m) => m[1],
    tone: "time",
  },
];

function classifyTone(label: string): SpecialTagTone {
  if (/季節|春|夏|秋|冬|期間|週末|假日|平日/.test(label)) return "seasonal";
  if (/限量|賣完|售完/.test(label)) return "limited";
  if (/排隊|號碼牌|訂位|預約/.test(label)) return "queue";
  return "time";
}

function cleanBullet(raw: string): string {
  return raw
    .replace(/^[•·\-–—*・\d.\s]+/, "")
    .replace(/[。！!]+$/, "")
    .trim();
}

function isFillerClause(clause: string): boolean {
  return /^(?:是.*(?:不可錯過|必訪|必吃|必去)|非常推薦|絕對不能錯過|值得一[試訪去吃])/.test(
    clause
  );
}

/**
 * Parse `highlights` and `recommend_reason` into:
 * 1) Deduplicated special highlight tags (seasonal / limited / queue / time-restricted)
 * 2) Concise, non-redundant bullet points
 * Works seamlessly for BOTH new structured AI output (`|` tags + `\n` bullets) and legacy prose!
 */
export function parsePlaceSummary(
  highlights: string,
  recommendReason: string
): ParsedPlaceSummary {
  const tags: SpecialTag[] = [];
  const seenLabels = new Set<string>();

  const pushTag = (label: string, tone: SpecialTagTone) => {
    const clean = label.trim();
    if (!clean || clean.length > 16) return;
    if (seenLabels.has(clean)) return;
    seenLabels.add(clean);
    tags.push({ label: clean, tone });
  };

  const trimmedReason = (recommendReason || "").trim();
  const trimmedHighlights = (highlights || "").trim();

  // 1. If recommend_reason is already structured tag format ("冬季限定|每日限量|提早排隊")
  const isStructuredTagLine =
    trimmedReason.length > 0 &&
    (trimmedReason.includes("|") ||
      (trimmedReason.length <= 16 && !/[，。]/.test(trimmedReason)));

  if (isStructuredTagLine) {
    for (const part of trimmedReason.split("|")) {
      const label = part.trim();
      if (label) pushTag(label, classifyTone(label));
    }
  }

  // 2. Scan combined text for seasonal / limited / queue / time cues (deduplicated)
  const combined = `${trimmedHighlights}\n${trimmedReason}`;
  for (const rule of SPECIAL_PATTERNS) {
    const m = combined.match(rule.regex);
    if (m) {
      pushTag(rule.label(m), rule.tone);
    }
  }

  // 3. Build concise, deduplicated bullets
  const bullets: string[] = [];
  const pushBullet = (raw: string) => {
    const c = cleanBullet(raw);
    if (!c || c.length < 3 || isFillerClause(c)) return;
    // Skip clauses that merely repeat an already-extracted special tag verbatim
    const strippedOfTags = Array.from(seenLabels).reduce(
      (acc, lbl) => acc.replace(lbl, ""),
      c
    );
    if (strippedOfTags.replace(/[，、的且又也建議去\s]/g, "").length < 4) {
      return;
    }
    // Deduplicate overlapping bullets
    const dup = bullets.some(
      (b) => b.includes(c) || c.includes(b) || shareHighOverlap(b, c)
    );
    if (!dup && bullets.length < 4) {
      bullets.push(c);
    }
  };

  if (trimmedHighlights.includes("\n")) {
    for (const line of trimmedHighlights.split("\n")) {
      pushBullet(line);
    }
  } else if (trimmedHighlights) {
    for (const clause of trimmedHighlights.split(/[。！？；\n]/)) {
      if (clause.trim().length > 28) {
        for (const sub of clause.split(/[，、]/)) {
          pushBullet(sub);
        }
      } else {
        pushBullet(clause);
      }
    }
  }

  // Only mine recommend_reason for extra bullets if it wasn't structured tags and we still have room
  if (!isStructuredTagLine && trimmedReason && bullets.length < 3) {
    for (const clause of trimmedReason.split(/[。！？；，\n]/)) {
      pushBullet(clause);
    }
  }

  return {
    tags: tags.slice(0, 4),
    bullets: bullets.slice(0, 3),
  };
}

function shareHighOverlap(a: string, b: string): boolean {
  const cleanA = a.replace(/[\s，、。]/g, "");
  const cleanB = b.replace(/[\s，、。]/g, "");
  if (cleanA.length < 6 || cleanB.length < 6) return false;
  let hits = 0;
  for (let i = 0; i <= cleanA.length - 3; i++) {
    if (cleanB.includes(cleanA.slice(i, i + 3))) hits++;
  }
  return hits / Math.max(1, cleanA.length - 2) > 0.55;
}
