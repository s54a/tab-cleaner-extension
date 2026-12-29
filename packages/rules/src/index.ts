export {
  type CompiledRules,
  compileRules,
  extractLines,
  isPresetActive,
  matchUrl,
  type RuleEntry,
  type RuleMatchResult,
  type SanitizeResult,
  sanitizePatterns,
  togglePresetLines,
  toMatcher,
} from "./matcher";
export {
  CLOSE_PRESETS,
  DEFAULT_CLOSE_PATTERNS,
  DEFAULT_EXCLUDE_PATTERNS,
  KEEP_PRESETS,
  type RulePreset,
} from "./presets";
