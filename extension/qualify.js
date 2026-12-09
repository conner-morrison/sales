/**
 * The qualification decision.
 *
 * Pure: no DOM, no chrome.*, no storage, so it runs under Node for the tests and in the
 * extension for real verdicts. Anything needing the browser belongs to the caller.
 */

const UNKNOWN = "(unknown)";

// A LinkedIn "generated summary" stands in for a headline when the person wrote none.
// It names an employer and a school but never a job, so it cannot support a verdict.
const GENERATED_HEADLINE = /^\s*(experience|education)\s*:/i;

function clean(v) {
  return String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function field(prospect, key) {
  const v = prospect ? prospect[key] : undefined;
  return v === undefined ? null : v;
}

/**
 * The text describing what this person does now.
 *
 * The title, or the headline when there is no title. The headline is only a fallback
 * because it carries slogans and skill lists -- "ex-consultant", "building for
 * designers" -- and matching rules against that prose rejects people for words that
 * were never their job.
 */
export function currentRole(prospect) {
  const title = clean(field(prospect, "title"));
  if (title && title !== UNKNOWN) return title;
  const headline = clean(field(prospect, "headline"));
  if (!headline || headline === UNKNOWN || GENERATED_HEADLINE.test(headline)) return "";
  return headline;
}

/** Roles as an array, whether they arrived as JSON text or already parsed. */
function rolesOf(prospect) {
  const raw = field(prospect, "roles_json") ?? field(prospect, "roles");
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Every job title on this prospect: the current one plus the whole history. */
export function historyRoles(prospect) {
  const titles = [clean(field(prospect, "title"))];
  for (const r of rolesOf(prospect)) {
    if (r && typeof r === "object") titles.push(clean(r.title));
  }
  return titles.filter((t) => t && t !== UNKNOWN);
}

/**
 * Career length in months, inferred from the earliest year in the role history.
 *
 * A fallback for profiles whose lead page stated no total. Deliberately generous: it
 * measures from the earliest year found to today, which over-counts if a role is listed
 * out of order. Since this number can only ever *reject* someone, over-counting is the
 * safe direction to be wrong in.
 */
function monthsFromHistory(prospect, today = new Date()) {
  const roles = rolesOf(prospect);
  if (!roles.length) return null;
  const years = [];
  for (const r of roles) {
    if (!r || typeof r !== "object") continue;
    for (const f of ["dates", "duration"]) {
      const text = String(r[f] ?? "");
      for (const m of text.matchAll(/\b(19[7-9]\d|20[0-4]\d)\b/g)) years.push(Number(m[1]));
    }
  }
  if (!years.length) return null;
  return Math.max(0, (today.getFullYear() - Math.min(...years)) * 12);
}

/** Total professional experience, or null when the profile does not say. */
export function experienceMonths(prospect, today = new Date()) {
  const stated = field(prospect, "experience_months");
  // Truthy, not just non-null: a stated zero means "not stated", so it falls through to
  // the history rather than rejecting someone on a number nobody wrote down.
  if (stated) return Math.trunc(Number(stated));
  return monthsFromHistory(prospect, today);
}

/**
 * The first keyword found as a whole word in `text`, or null.
 *
 * Whole-word so "Securities Analyst" in finance does not trip "security", and
 * "Designer" does not fire on "Design Systems Engineer"... which it would, so the
 * ordering of the rules is what protects that case, not the matcher.
 *
 * A space in a keyword matches any run of whitespace, so "entry level" still matches a
 * title that arrived with a newline or a double space in it.
 */
export function matches(text, keywords) {
  for (const kw of keywords || []) {
    if (new RegExp(termPattern(kw)).test(text)) return kw;
  }
  return null;
}

function termPattern(kw) {
  const escaped = String(kw).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return "(?<![a-z0-9])" + escaped.replace(/ /g, "\\s+") + "(?![a-z0-9])";
}

/** A pack's entries as terms, each a list of its spellings. */
function termsOf(pack) {
  return (pack || []).map((e) => (Array.isArray(e) ? e : [e]));
}

/** Every spelling in a pack, for checks that only ask whether any of them is there. */
export function spellings(pack) {
  return termsOf(pack).flat();
}

/**
 * The different terms of `pack` that `text` names, each as the spelling found.
 *
 * Longest spellings first, and each match is blanked once counted, so "generative ai"
 * is one term rather than two with the "ai" inside it. An "AI" elsewhere in the text is
 * still there to count -- though, being a spelling of a term already found, as nothing.
 */
export function distinctTerms(text, pack) {
  return [...termsFound(text, pack).values()];
}

/** The same, as a map from each term's place in the pack to the spelling found. */
function termsFound(text, pack) {
  const all = termsOf(pack)
    .flatMap((term, i) => term.map((s) => [String(s), i]))
    .sort((a, b) => b[0].length - a[0].length);
  let rest = text;
  const found = new Map();
  for (const [s, i] of all) {
    const re = new RegExp(termPattern(s), "g");
    if (!re.test(rest)) continue;
    if (!found.has(i)) found.set(i, s);
    rest = rest.replace(re, " ");
  }
  return found;
}

/** Half-to-even, matching the original scorer this threshold was carried over from. */
function roundHalfToEven(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * A verdict is yes or no. There is no third answer.
 *
 * There used to be: a profile we could not read was held back as "needs a human look",
 * on the principle that missing data should not reject anyone. That queue is gone by
 * choice -- anything not positively qualified is rejected, and an unreadable profile
 * is simply one of those. The `disqualifier` still records WHY, so a run that rejects
 * everything for unreadable_role is diagnosable as a rendering problem rather than a
 * persona that matched nobody.
 *
 * It carries no confidence number either. A rule is not sure of anything; it either
 * matched or it did not.
 */
function verdict(fit, reason, disqualifier = null) {
  return { fit, reasons: [reason], disqualifiers: disqualifier ? [disqualifier] : [] };
}

/** Quote a string for a reason line, preferring single quotes. */
function repr(s) {
  const str = String(s);
  return str.includes("'") && !str.includes('"') ? `"${str}"` : `'${str.replace(/'/g, "\\'")}'`;
}

/** 5 rather than 5.0, while 4.5 stays 4.5. */
function fmtG(n) {
  return String(Number(n));
}

/**
 * Does this title name a software role?
 *
 * Returns the matching term, or null. A role term alone passes, and either kind fails
 * if the title names a field that is not software -- "Civil Engineer", "Interior
 * Architect". A broad term (project manager, consultant) needs software beside it:
 * in the title, or, when `profile` text is given, anywhere in the profile. Without
 * `profile` -- the search card -- a broad term passes on its own, to be judged again
 * once the lead page has been read.
 */
export function softwareRole(title, rules, profile = null) {
  const t = clean(title);
  if (!t || t === UNKNOWN) return null;
  if (matches(t, rules.non_software_fields)) return null;
  const direct = matches(t, rules.role_terms);
  if (direct) return direct;
  const broad = matches(t, rules.role_terms_need_software);
  if (!broad) return null;
  if (profile === null) return broad;
  if (matches(t, rules.software_context)) return broad;
  if (matches(profile, rules.software_profile_terms)) return broad;
  if (matches(profile, stackSpellings(rules.stack_tiers))) return broad;
  return null;
}

/** Every spelling in every tier of every stack, sides included. */
function stackSpellings(tiers) {
  const out = [];
  for (const t of Object.values(tiers || {})) {
    if (!t || typeof t !== "object") continue;
    for (const tier of ["title", "core", "weak"]) out.push(...spellings(t[tier]));
    out.push(...stackSpellings({ front: t.front, back: t.back }));
  }
  return out;
}

/** All the text a profile has, lower-cased, for the "anywhere in the profile" checks. */
function profileText(p) {
  const parts = [field(p, "title"), field(p, "headline"), field(p, "about"),
                 field(p, "company"), field(p, "experience_text"), field(p, "skills_text"),
                 field(p, "education_text"), field(p, "volunteering_text")];
  for (const r of rolesOf(p)) if (r) parts.push(r.title, r.company, r.description);
  return clean(parts.filter(Boolean).join(" \n "));
}

/** Every employer in the history, current one included. */
function companiesOf(p) {
  const list = [field(p, "company")];
  for (const r of rolesOf(p)) if (r) list.push(r.company);
  return list.map(clean).filter(Boolean);
}

function educationOf(p) {
  const e = field(p, "education");
  return Array.isArray(e) ? e : [];
}

/** The term by which any education entry shows this kind of degree, or null. */
function degreeFound(p, kind, rules) {
  const mbaWords = /master of business administration|\bm\.?b\.?a\b|\bemba\b/gi;
  for (const entry of educationOf(p)) {
    const text = clean([entry.school, entry.degree, entry.detail].filter(Boolean).join(" "));
    // An MBA is a master's too, but it is asked for separately: do not let it pass for
    // an MS.
    const seen = kind === "ms" ? text.replace(mbaWords, " ") : text;
    const kw = matches(seen, rules.degrees[kind] || []);
    if (kw) return kw;
  }
  return null;
}

const STACK_NAMES = { ai: "AI", fullstack: "Full-stack", data: "Data",
                      quantum: "Quantum" };
const DEGREE_NAMES = { bs: "BS", ms: "MS", phd: "PhD", mba: "MBA" };

/**
 * The whole qualification decision for a lead page. Pure function of the profile, the
 * term lists and the popup's filters.
 *
 * Every check must pass. Each failure names itself, so the log says why.
 */
export function classify(prospect, rules, filters = {}, today = new Date(), mode = "dev") {
  if (mode !== "dev") return classifyPersona(prospect, rules, filters, today, mode);
  const q = rules;
  const f = filters;
  const passed = [];

  // The card's title test again: a card with no title was let through unread.
  const role = currentRole(prospect);
  if (!role) {
    return verdict(false, "No job title could be read from the profile", "unreadable_role");
  }
  const text = profileText(prospect);
  const roleKw = softwareRole(role, q, text);
  if (!roleKw) {
    return verdict(false, `Current role ${repr(role)} is not a software role`,
                   "not_a_software_role");
  }
  passed.push(repr(role));

  const excluded = matches(text, q.exclude_anywhere);
  if (excluded) {
    return verdict(false, `Profile mentions ${repr(excluded)}`, "excluded_term");
  }

  const years = experienceCheck(prospect, f, today);
  if (years.fail) return years.fail;
  if (years.passed) passed.push(years.passed);

  // The person's one stack, the highest scored, must be one of those ticked.
  const ticked = Object.keys(STACK_NAMES).filter((k) => f.stacks && f.stacks[k]);
  if (ticked.length) {
    const s = stackScores(prospect, q, today);
    const board = Object.keys(STACK_NAMES)
      .map((k) => `${STACK_NAMES[k]} ${fmtG(s.points[k])}`).join(", ");
    if (!s.top.length) {
      return verdict(false, `No tech stack (${board}; ` +
        `${fmtG(s.min)} points needed)`, "no_tech_stack");
    }
    const names = s.top.map((k) => STACK_NAMES[k]).join(" and ");
    const hit = s.top.find((k) => ticked.includes(k));
    if (!hit) {
      return verdict(false, `Tech stack is ${names}, not a ticked one (${board})`,
                     "other_tech_stack");
    }
    passed.push(`${names} (${board}: ${s.words[hit].join(", ")})`);
  }

  const all = f.all || {};
  const failed = checkGroups([
    [backgroundChecks(prospect, text, q, f), all.background, "no_background"],
    [degreeChecks(prospect, q, f), all.degrees, "no_degree"],
  ], passed);
  if (failed) return failed;

  return verdict(true, passed.join("; "));
}

/**
 * The popup's Experience box: { fail } with a rejection, or { passed } naming the years,
 * or {} when neither a minimum nor a maximum is set.
 */
function experienceCheck(prospect, f, today) {
  const months = experienceMonths(prospect, today);
  const need = roundHalfToEven((Number(f.min_years) || 0) * 12);
  // The maximum is inclusive -- 20 lets exactly 20.0 through -- and ignored when it is
  // below the minimum, where nobody could pass (the popup says so).
  const maxYears = Number(f.max_years) || 0;
  const cap = maxYears && maxYears >= (Number(f.min_years) || 0)
    ? roundHalfToEven(maxYears * 12) : 0;
  if (!need && !cap) return {};
  if (months === null) {
    return { fail: verdict(false, "Years of experience could not be read",
                           "unreadable_experience") };
  }
  if (months < need) {
    return { fail: verdict(false,
      `${(months / 12).toFixed(1)} years of experience, under the ` +
      `${fmtG(f.min_years)}-year minimum`, "under_minimum_experience") };
  }
  if (cap && months > cap) {
    return { fail: verdict(false,
      `${(months / 12).toFixed(1)} years of experience, over the ` +
      `${fmtG(maxYears)}-year maximum`, "over_maximum_experience") };
  }
  return { passed: `${(months / 12).toFixed(1)} years` };
}

/**
 * Groups of ticked checks, each [checks, every, code]. Inside a group any one passing
 * is enough, unless the group's AND (`every`) is ticked; the groups themselves must all
 * pass. A group with nothing ticked is not asked. Returns the first rejection, or null
 * after adding each group's hits to `passed`.
 */
function checkGroups(groups, passed) {
  for (const [checks, every, code] of groups) {
    if (!checks.length) continue;
    const misses = checks.filter((c) => !c.hit);
    const hits = checks.filter((c) => c.hit);
    if (every ? misses.length : !hits.length) {
      return verdict(false, misses.map((c) => c.miss).join("; "), code);
    }
    passed.push(hits.map((c) => c.hit).join(", "));
  }
  return null;
}

// --- the CEO and HR tabs ----------------------------------------------------------

const ROLE_NAMES = {
  ceo: { founder: "Founder", ceo: "CEO", cto: "CTO", vp: "VP / Head" },
  hr: { recruiter: "Recruiter", ta: "Talent acquisition", hr: "HR management" },
};
const TAB_NAMES = { dev: "software", ceo: "decision maker", hr: "recruiting or HR" };

/** The roles to look for: those ticked, or every one of the tab's when none is. */
function wantedRoles(mode, f) {
  const all = Object.keys(ROLE_NAMES[mode] || {});
  const ticked = all.filter((k) => f.roles && f.roles[k]);
  return ticked.length ? ticked : all;
}

/**
 * The roles a title names, as { role: spelling }, among `wanted`.
 *
 * Longest spellings first across every role, each blanked once counted, so "Vice
 * President" is VP and not also the CEO's "president", and "Head of Engineering" is
 * CTO and not also the VP's "head of".
 */
function rolesInTitle(title, persona, wanted) {
  const all = [];
  for (const [role, pack] of Object.entries(persona.roles || {})) {
    for (const s of spellings(pack)) all.push([String(s), role]);
  }
  all.sort((a, b) => b[0].length - a[0].length);
  let rest = clean(title);
  const found = {};
  for (const [s, role] of all) {
    const re = new RegExp(termPattern(s), "g");
    if (!re.test(rest)) continue;
    if (wanted.includes(role) && !found[role]) found[role] = s;
    rest = rest.replace(re, " ");
  }
  return found;
}

/** Jobs dated "Present": the ones a person holds now. */
function currentRoles(p) {
  return rolesOf(p).filter((r) => r && typeof r === "object" &&
                                  /present|current|now/i.test(String(r.dates ?? "")));
}

/** Every title the person holds now: the top title, or the headline, and the current jobs. */
function currentTitles(p) {
  const list = [currentRole(p), ...currentRoles(p).map((r) => clean(r.title))];
  return [...new Set(list.filter((t) => t && t !== UNKNOWN))];
}

/** Every employer the person works for now. */
function currentCompanies(p) {
  const list = [field(p, "company"), ...currentRoles(p).map((r) => r.company)];
  return [...new Set(list.map(clean).filter((c) => c && c !== UNKNOWN))];
}

/** What the person says about now: current jobs, headline and About. */
function currentText(p) {
  const parts = [field(p, "title"), field(p, "headline"), field(p, "about"),
                 field(p, "company")];
  for (const r of currentRoles(p)) parts.push(r.title, r.company, r.description);
  return clean(parts.filter(Boolean).join(" \n "));
}

/**
 * The CEO and HR decision. Same shape as the Dev one -- the title first, then the
 * exclusions, the years and the ticked groups -- with the tab's roles standing in for
 * the software role and the tech stack.
 */
function classifyPersona(prospect, rules, f, today, mode) {
  const persona = (rules.personas || {})[mode];
  if (!persona) return verdict(false, `No rules for the ${mode} tab`, "no_rules");
  const passed = [];

  const titles = currentTitles(prospect);
  if (!titles.length) {
    return verdict(false, "No job title could be read from the profile", "unreadable_role");
  }
  const wanted = wantedRoles(mode, f);
  let hit = null;
  for (const t of titles) {
    if (matches(t, persona.exclude_title)) continue;
    const found = rolesInTitle(t, persona, wanted);
    const role = wanted.find((k) => found[k]);
    if (role) { hit = { title: t, role, word: found[role] }; break; }
  }
  if (!hit) {
    return verdict(false, `Current role ${titles.map(repr).join(", ")} is not ` +
                          `${aRole(wantedNames(mode, f))}`, "not_a_wanted_role");
  }
  passed.push(`${ROLE_NAMES[mode][hit.role]}: ${repr(hit.title)}`);

  const text = profileText(prospect);
  const excluded = matches(text, rules.exclude_anywhere);
  if (excluded) {
    return verdict(false, `Profile mentions ${repr(excluded)}`, "excluded_term");
  }

  const years = experienceCheck(prospect, f, today);
  if (years.fail) return years.fail;
  if (years.passed) passed.push(years.passed);

  const all = f.all || {};
  const extra = mode === "ceo"
    ? [companyChecks(prospect, rules, persona, f, hit), all.company, "no_company_match"]
    : [focusChecks(prospect, persona, f), all.focus, "no_focus_match"];
  const failed = checkGroups([extra], passed);
  if (failed) return failed;

  return verdict(true, passed.join("; "));
}

/** "CEO or CTO", or the tab's own word when no role is ticked. */
function wantedNames(mode, f) {
  const all = Object.keys(ROLE_NAMES[mode] || {});
  const ticked = all.filter((k) => f.roles && f.roles[k]);
  if (!ticked.length) return TAB_NAMES[mode];
  return ticked.map((k) => ROLE_NAMES[mode][k]).join(" or ");
}

/** "a CEO role", "an HR management role". */
function aRole(names) {
  return `${/^(hr|[aeiou])/i.test(names) ? "an" : "a"} ${names} role`;
}

/** The CEO tab's Company group: Startup, Not big company. */
function companyChecks(prospect, rules, persona, f, hit) {
  const c = f.company || {};
  const checks = [];
  if (c.startup) {
    const kw = matches(currentText(prospect), spellings(persona.startup_terms));
    const why = hit.role === "founder" ? `founder title ${repr(hit.word)}` : kw && repr(kw);
    checks.push({ hit: why && `startup: ${why}`,
                  miss: "Nothing in the current jobs says startup" });
  }
  if (c.not_big) {
    const companies = currentCompanies(prospect);
    let big = null;
    for (const co of companies) { big = matches(co, rules.big_companies); if (big) break; }
    checks.push({
      hit: companies.length && !big ? `not a big company: ${repr(companies[0])}` : null,
      miss: big ? `Works at a big company (${repr(big)})`
                : "The current company could not be read",
    });
  }
  return checks;
}

/** The HR tab's Focus group: Tech hiring, In-house only. */
function focusChecks(prospect, persona, f) {
  const c = f.focus || {};
  const checks = [];
  const now = currentText(prospect);
  if (c.tech) {
    const kw = matches(now, spellings(persona.tech_terms));
    checks.push({ hit: kw && `tech hiring: ${repr(kw)}`,
                  miss: "Nothing in the current jobs says tech hiring" });
  }
  if (c.inhouse) {
    let agency = matches(now, spellings(persona.agency_terms));
    if (!agency) {
      for (const co of currentCompanies(prospect)) {
        agency = matches(co, persona.agencies);
        if (agency) break;
      }
    }
    checks.push({ hit: agency ? null : "in-house",
                  miss: `Agency recruiter (${repr(agency)})` });
  }
  return checks;
}

/**
 * Every stack's score for this profile, and the stack with the highest -- two or three
 * on a tie. `top` is empty when the best is under `min_points`.
 *
 * Words are read from two texts: the profile with the jobs that ended more than
 * `old_years` years ago taken out, and those old jobs. A word found only in the old
 * jobs counts `old_factor` of its worth. Full-stack counts only when it shows both
 * sides: its own words, or frontend and backend words reaching `side_min` each.
 *
 * Weak words add to a score but cannot make one: a stack with no title or core word
 * is never the person's stack, whatever its points.
 */
export function stackScores(prospect, rules, today = new Date()) {
  const sc = { title: 3, core: 1, weak: 0.5, old_years: 5, old_factor: 0.5,
               min_points: 2, side_min: 1, ...(rules.stack_scoring || {}) };
  const ev = stackEvidence(prospect, sc.old_years, today);
  const tiers = rules.stack_tiers || {};
  const points = {};
  const words = {};
  const strong = {};
  for (const k of Object.keys(STACK_NAMES)) {
    const t = tiers[k] || {};
    const own = tierScore(t, ev, sc);
    points[k] = own.points;
    words[k] = own.words;
    strong[k] = own.strong;
    if (k !== "fullstack") continue;
    const front = tierScore(t.front || {}, ev, sc);
    const back = tierScore(t.back || {}, ev, sc);
    const both = own.points > 0 ||
      (front.points >= sc.side_min && back.points >= sc.side_min);
    points[k] = both ? own.points + front.points + back.points : 0;
    words[k] = [...own.words, ...front.words.map((w) => `front ${w}`),
                ...back.words.map((w) => `back ${w}`)];
    strong[k] = own.strong || front.strong || back.strong;
    const barred = matches(currentRole(prospect), t.exclude_titles);
    if (barred) {
      points[k] = 0;
      strong[k] = false;
      words[k] = [`current title names ${repr(barred)}`];
    }
  }
  const best = Math.max(0, ...Object.keys(points).filter((k) => strong[k]).map((k) => points[k]));
  const top = best >= sc.min_points
    ? Object.keys(points).filter((k) => strong[k] && Math.abs(points[k] - best) < 1e-9) : [];
  return { points, words, top, min: sc.min_points };
}

/** One stack's (or one side's) points, and the words that earned them. */
function tierScore(t, ev, sc) {
  let points = 0;
  let strong = false;
  const words = [];
  const title = matches(ev.titles, spellings(t.title));
  const oldTitle = title ? null : matches(ev.oldTitles, spellings(t.title));
  if (title) {
    points += sc.title;
    words.push(`title ${repr(title)}`);
  } else if (oldTitle) {
    points += sc.title * sc.old_factor;
    words.push(`old title ${repr(oldTitle)}`);
  }
  if (title || oldTitle) strong = true;
  for (const tier of ["core", "weak"]) {
    const now = termsFound(ev.recent, t[tier]);
    const old = termsFound(ev.old, t[tier]);
    if (tier === "core" && (now.size || old.size)) strong = true;
    for (const s of now.values()) {
      points += sc[tier];
      words.push(tier === "weak" ? `${repr(s)} weak` : repr(s));
    }
    for (const [i, s] of old) {
      if (now.has(i)) continue;
      points += sc[tier] * sc.old_factor;
      words.push(`${repr(s)} old`);
    }
  }
  return { points, words, strong };
}

/**
 * The profile split by age: titles held now or in the last `oldYears` years, the
 * titles before that, and the text of each. A job whose dates did not read counts as
 * recent -- a missing date should not halve anyone's evidence.
 */
function stackEvidence(p, oldYears, today) {
  const cutoff = today.getFullYear() - oldYears;
  const titles = [clean(field(p, "title"))];
  const old = [];
  for (const r of rolesOf(p)) {
    if (!r || typeof r !== "object") continue;
    const end = roleEndYear(r.dates, today);
    if (end === null || end >= cutoff) titles.push(clean(r.title));
    else old.push(r);
  }
  // The old jobs come out of the recent text: their descriptions, and their titles
  // unless a recent job carries the same one.
  let recent = profileText(p);
  const oldParts = [];
  for (const r of old) {
    const t = clean(r.title);
    const d = clean(r.description);
    if (d) recent = recent.split(d).join(" ");
    if (t && !titles.includes(t)) recent = recent.split(t).join(" ");
    oldParts.push(t, d);
  }
  return {
    titles: titles.filter((t) => t && t !== UNKNOWN).join(" \n "),
    oldTitles: old.map((r) => clean(r.title)).filter(Boolean).join(" \n "),
    recent,
    old: oldParts.filter(Boolean).join(" \n "),
  };
}

/** The year a job ended: this year while it runs, null when its dates show no year. */
function roleEndYear(dates, today) {
  const text = String(dates ?? "");
  if (/present|current|now/i.test(text)) return today.getFullYear();
  const years = [...text.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  return years.length ? Math.max(...years) : null;
}

// Each of these returns one {hit, miss} per ticked box: `hit` names what was found, or
// is null, and `miss` says what was missing.

function backgroundChecks(prospect, text, q, f) {
  const checks = [];
  if (f.speaking) {
    const kw = matches(text, q.speaking);
    checks.push({ hit: kw && `speaking: ${repr(kw)}`,
                  miss: "Nothing about speaking, teaching or mentoring" });
  }
  if (f.big_company) {
    let kw = null;
    for (const c of companiesOf(prospect)) { kw = matches(c, q.big_companies); if (kw) break; }
    checks.push({ hit: kw && `company: ${repr(kw)}`, miss: "No big company in the experience" });
  }
  if (f.big_university) {
    let kw = null;
    for (const e of educationOf(prospect)) {
      kw = matches(clean(e.school), q.big_universities);
      if (kw) break;
    }
    checks.push({ hit: kw && `university: ${repr(kw)}`,
                  miss: "No big university in the education" });
  }
  return checks;
}

function degreeChecks(prospect, q, f) {
  return Object.keys(DEGREE_NAMES).filter((k) => f.degrees && f.degrees[k]).map((k) => ({
    hit: degreeFound(prospect, k, q) && `degree: ${DEGREE_NAMES[k]}`,
    miss: `No ${DEGREE_NAMES[k]} in the education`,
  }));
}

/** YES or NO. Anything not positively qualified is a rejection. */
export function verdictOf(res) {
  return res.fit ? "YES" : "NO";
}

/**
 * Judge a search card, before any lead page has been opened: its title, and nothing
 * else.
 *
 * Returns a rejection verdict, or null meaning "open the lead page". A card with no
 * title is null too: the lead page is routinely richer than the card, and rejecting on
 * a blank is rejecting on our own missing data.
 */
export function screenCard(card, rules, mode = "dev", filters = {}) {
  const title = clean(field(card, "title"));
  if (!title || title === UNKNOWN) return null;
  if (mode !== "dev") {
    const persona = (rules.personas || {})[mode];
    if (!persona) return null;
    const excluded = matches(title, persona.exclude_title);
    if (!excluded) {
      const wanted = wantedRoles(mode, filters);
      if (Object.keys(rolesInTitle(title, persona, wanted)).length) return null;
    }
    return verdict(false, excluded
      ? `Card title ${repr(title)} names ${repr(excluded)}`
      : `Card title ${repr(title)} is not ${aRole(wantedNames(mode, filters))}`,
      "not_a_wanted_role");
  }
  if (softwareRole(title, rules)) return null;
  return verdict(false, `Card title ${repr(title)} is not a software role`,
                 "not_a_software_role");
}
