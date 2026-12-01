export type AbuseSeverity = 'none' | 'low' | 'medium' | 'high';

export interface AbuseInspectionResult {
  flagged: boolean;
  severity: AbuseSeverity;
  categories: string[];
  blockDelivery: boolean;
  strikeIncrement: number;
}

interface RulePattern {
  category: string;
  severity: Exclude<AbuseSeverity, 'none'>;
  regex: RegExp;
}

const ABUSE_RULES: RulePattern[] = [
  {
    category: 'underage_disclosure',
    severity: 'high',
    regex: /\b(i\s*am|i'm|im)\s*(1[0-7]|[6-9])\s*(years?\s*old|yo|y\/o)\b/i,
  },
  {
    category: 'severe_harassment',
    severity: 'high',
    regex: /\b(kill\s+yourself|kys|go\s+die|rape\s+you)\b/i,
  },
  {
    category: 'explicit_solicitation',
    severity: 'high',
    regex: /\b(send\s+nudes|show\s+(me\s+)?(your\s+)?(dick|cock|pussy|tits)|cam\s*sex)\b/i,
  },
  {
    category: 'gender_solicitation',
    severity: 'medium',
    regex: /^\s*(m\s*or\s*f|f\s*or\s*m|asl|m\/f|are\s+u\s+(a\s+)?(boy|girl|male|female))\??\s*$/i,
  },
  {
    category: 'phishing_or_spam_link',
    severity: 'medium',
    regex: /(https?:\/\/[^\s]*\b(bit\.ly|tinyurl|t\.me|onlyfans|telegram\.me)\b|free\s+crypto\s+giveaway)/i,
  },
  {
    category: 'flood_repetition',
    severity: 'low',
    regex: /(.)\1{18,}/,
  },
];

const SEVERITY_RANK: Record<AbuseSeverity, number> = { none: 0, low: 1, medium: 2, high: 3 };

export class AbuseDetectorService {
  inspectText(content: string): AbuseInspectionResult {
    const normalized = content.trim();
    if (!normalized) {
      return { flagged: false, severity: 'none', categories: [], blockDelivery: false, strikeIncrement: 0 };
    }

    const categories: string[] = [];
    let maxSeverity: AbuseSeverity = 'none';

    for (const rule of ABUSE_RULES) {
      if (rule.regex.test(normalized)) {
        categories.push(rule.category);
        if (SEVERITY_RANK[rule.severity] > SEVERITY_RANK[maxSeverity]) {
          maxSeverity = rule.severity;
        }
      }
    }

    const flagged = categories.length > 0;
    return {
      flagged,
      severity: maxSeverity,
      categories,
      blockDelivery: maxSeverity === 'high',
      strikeIncrement: maxSeverity === 'high' ? 2 : maxSeverity === 'medium' ? 1 : 0,
    };
  }
}

export const abuseDetectorService = new AbuseDetectorService();