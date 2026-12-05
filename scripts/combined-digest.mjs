import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";

import nodemailer from "nodemailer";
import Parser from "rss-parser";

const eastern = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const DAY = 86400000;
const fda = /\b(?:FDA|Food and Drug Administration)\b/i;
const decision = /\b(?:approv(?:al|ed|es)|clear(?:s|ance|ed)|complete response letter|reject(?:s|ed|ion)|clinical hold|boxed warning|relabel|withdraw(?:al|s|n)|safety communication)\b/i;
const genomics = /chromatin|epigen|methylom|dna methylation|histone|enhancer|transcription factor|regulatory variant|gene regulat|single.cell|single.molecule|spatial omics|multi.omics|cell atlas|perturb.seq|functional genomic|caqtl|eqtl|pqtl|colocali[sz]ation|fine.mapp|human genetics|gwas|non.cod(?:ing|ing)|reprogramming|proteomic (?:clock|aging)|senescen/i;
const methods = /single.cell|single.molecule|multi.omics|microgel|sample index|methylom|footprint|throughput|benchmark|sensitivity|regulatory grammar|sequence.to.function|peptide synthesis|manufacturing|screen/i;
const aging = /\b(?:age.related|aging|ageing|senescen\w*|frailty|dementia|alzheimer\w*|parkinson\w*|neurodegenerat\w*|cardiometabolic|cardiovascular|atherosclero\w*|heart failure|obesity|diabet\w*|sarcopenia|osteoporos\w*|macular degeneration|chronic kidney disease|MASH|NASH|fibrosis)\b/i;
const pediatric = /\b(?:pediatric|paediatric|children|adolescents?)\b|years of age who have/i;
const biotechAI = /\b(?:artificial intelligence|machine learning|deep learning|foundation models?|generative AI|AI.driven|AI.powered|AI.discovery|AI.platform|AI model|automated lab|lab automation)\b/i;
const business = /\b(?:acqui\w+|spinout|founder|series [a-e]|financ\w+|licens\w+|partner\w*|layoffs?|restructur\w+|pipeline|trial|IPO|deal|M&A|commercial\w+)\b/i;
const opportunity = /fellowship|scholarship|post.bac|internship|research assistant|research associate|venture fellow|investment analyst|equity research|competitive intelligence|business development|accelerator|seed fund|application|abstract submission|scientist training|physician.scientist/i;
const unitedKingdom = /\b(?:rhodes|marshall scholarship|gates cambridge|churchill scholarship|fulbright (?:uk|united kingdom)|wellcome|united kingdom|UK|Oxford|Cambridge,? (?:England|UK)|London|Edinburgh|Manchester|Glasgow)\b|\.ac\.uk\b|\.gov\.uk\b/i;
const funders = /biotech|life sciences|healthcare|biopharma|pharma|genomic|translational|academia|research|scientist|medicine|clinical|hertz|h[kh]mi|gilliam|NIH|p\.?\s*d\.? soros|schmidt|nucleate|activate/i;
const newsletter = /want to stay on top|sign up for (?:our|the) newsletter|welcome to (?:the|this)|^(?:fierce pharma asia|biotech news today|the morning readout)/i;
const geopolitics = /\b(?:war|election|parliament|supreme court|sanctions|economic|trade|tariffs?|ceasefire|health care|healthcare|climate|migration|displaced|united nations|humanitarian)\b/i;
const verifiedPrograms = [
  {
    title: "NIH Summer Internship Program",
    source: "NIH Office of Intramural Training & Education",
    url: "https://www.training.nih.gov/research-training/pb/sip/",
    verifiedOn: "2026-12-05", lastDay: "2027-01-26",
    meta: "Closes Jan. 26 at noon ET",
    detail: "In-person intramural research across basic, translational and clinical labs. U.S. citizenship or permanent residence required. Check training-stage eligibility."
  },
  {
    title: "LifeSci NYC Internship Program",
    source: "LifeSci NYC",
    url: "https://lifesci.nyc/student-application",
    verifiedOn: "2026-12-05", lastDay: "2027-08-31",
    meta: "Rolling, with role-specific dates",
    detail: "Paid life-sciences placements for students and recent graduates. The common application covers industry roles, including business tracks."
  }
];

function shift(date, days) {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
}

function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return "";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|at_|rss$|feed$)/i.test(key)) url.searchParams.delete(key);
    }
    return url.href;
  } catch {
    return "";
  }
}

function plain(value) {
  return String(value ?? "").replace(/<\/?[a-z][^>]*>/gi, "").replace(/\s+/g, " ").trim();
}

function shorten(value, max = 340) {
  const text = plain(value);
  return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

function textOf(item) {
  return [item.title, item.sourceName, ...(item.digest ?? [])].join(" ");
}

function dateLabel(item) {
  return item.publishedAt?.slice(0, 10) ?? "";
}

function digestPath(root, date) {
  return join(root, date.slice(0, 4), date + ".json");
}

function entry(item, detail, meta) {
  return { title: plain(item.title), url: safeUrl(item.canonicalUrl || item.url),
    source: item.sourceName, date: dateLabel(item), detail: shorten(detail), meta };
}

function select(items, predicate, importance, date, days = 3) {
  const oldest = shift(date, -days);
  return items.filter(item => {
    const day = dateLabel(item) || item.firstSeenAt;
    return day >= oldest && day <= date && predicate(item);
  }).sort((a, b) => importance(b) - importance(a) ||
    dateLabel(b).localeCompare(dateLabel(a)) || (b.score ?? 0) - (a.score ?? 0));
}

async function get(url, type = "json") {
  const response = await fetch(url, { signal: AbortSignal.timeout(8500) });
  if (!response.ok) throw new Error(new URL(url).hostname + " HTTP " + response.status);
  return type === "json" ? response.json() : response.text();
}

async function radarDigest(date) {
  const root = "https://raw.githubusercontent.com/emehra1/vita-radar/main/data/digests";
  for (const day of [date, shift(date, -1), shift(date, -2)]) {
    const url = root + "/" + day.slice(0, 4) + "/" + day + ".json";
    try {
      return await get(url);
    } catch (error) {
      if (!String(error).endsWith("HTTP 404")) throw error;
    }
  }
  throw new Error("No recent Vita Radar edition");
}

async function newTrials(date) {
  const conditions = [
    "Alzheimer Disease", "Parkinson Disease", "Heart Failure", "Atherosclerosis",
    "Chronic Kidney Disease", "Obesity", "Type 2 Diabetes", "Macular Degeneration",
    "Osteoporosis", "Sarcopenia", "Frailty", "Metabolic Dysfunction Associated Steatohepatitis"
  ].map(condition => '"' + condition + '"').join(" OR ");
  const parameters = new URLSearchParams({
    "query.cond": conditions,
    "query.term": "AREA[StudyFirstPostDate]RANGE[" + shift(date, -3) + "," + date + "] AND AREA[StudyType]INTERVENTIONAL",
    "pageSize": "70", "sort": "StudyFirstPostDate:desc",
    "fields": "NCTId,BriefTitle,Condition,Phase,StudyFirstPostDate,OverallStatus,EnrollmentCount,EnrollmentType,LeadSponsorName,PrimaryOutcomeMeasure,PrimaryOutcomeTimeFrame,ArmGroupLabel,ArmGroupType,StdAge"
  });
  const payload = await get("https://clinicaltrials.gov/api/v2/studies?" + parameters);
  return payload.studies.map(study => study.protocolSection).filter(protocol => {
    const ages = protocol.eligibilityModule?.stdAges ?? [];
    return ages.some(age => age === "ADULT" || age === "OLDER_ADULT") &&
      aging.test(protocol.conditionsModule?.conditions?.join(" ")) &&
      !pediatric.test(protocol.identificationModule.briefTitle);
  }).map(protocol => {
    const { nctId, briefTitle } = protocol.identificationModule;
    const design = protocol.designModule ?? {};
    const endpoint = protocol.outcomesModule?.primaryOutcomes?.[0];
    const control = protocol.armsInterventionsModule?.armGroups?.find(arm =>
      ["ACTIVE_COMPARATOR", "PLACEBO_COMPARATOR", "SHAM_COMPARATOR", "NO_INTERVENTION"].includes(arm.type));
    const phase = design.phases?.filter(p => p !== "NA").map(p => p.replace("PHASE", "Phase ").replace("EARLY_", "Early ")).join("/");
    const status = protocol.statusModule;
    return {
      title: briefTitle, url: "https://clinicaltrials.gov/study/" + nctId, source: "ClinicalTrials.gov",
      date: status.studyFirstPostDateStruct?.date, priority: phase?.includes("3") ? 2 : phase?.includes("2") ? 1 : 0,
      meta: [nctId, phase, status.overallStatus?.replaceAll("_", " ").toLowerCase(),
        design.enrollmentInfo?.count ? (design.enrollmentInfo.type === "ACTUAL" ? "Enrolled " : "Target enrollment ") + design.enrollmentInfo.count : ""].filter(Boolean).join(" · "),
      detail: [protocol.sponsorCollaboratorsModule?.leadSponsor?.name,
        endpoint && ("Primary endpoint: " + shorten(endpoint.measure, 125) +
          (endpoint.timeFrame ? " (" + shorten(endpoint.timeFrame, 74) + ")" : "")),
        control && ("Comparator arm: " + control.label)].filter(Boolean)
        .map(text => text.replace(/[.\s]+$/, "")).join(". ")
    };
  }).sort((a, b) => b.priority - a.priority || (b.date ?? "").localeCompare(a.date ?? ""));
}

async function supplementalFeeds(date) {
  const definitions = [
    ["world", "BBC News", "https://feeds.bbci.co.uk/news/world/rss.xml"],
    ["trade", "BioSpace", "https://www.biospace.com/all-news.rss"],
    ["policy", "UN News", "https://news.un.org/feed/subscribe/en/news/all/rss.xml"]
  ];
  const parser = new Parser();
  const results = await Promise.allSettled(definitions.map(async ([group, source, url]) => {
    const feed = await parser.parseString(await get(url, "text"));
    return [group, feed.items.map(item => ({
      title: item.title, url: item.link, sourceName: source,
      publishedAt: item.isoDate, digest: [item.contentSnippet ?? item.content ?? ""]
    })).filter(item => dateLabel(item) >= shift(date, -2) && dateLabel(item) <= date)];
  }));
  return Object.fromEntries(results.filter(result => result.status === "fulfilled").map(result => result.value));
}

function financingKeys(title) {
  const size = title.match(/\$([\d,.]+)\s*(million|billion|[mb])\b/i);
  const round = title.match(/\bseries ([a-e])\b/i);
  if (!size || !round) return [];
  const terms = title.match(/\b[A-Z][A-Za-z0-9]{3,}\b/g) ?? [];
  const generic = /^(?:China|United|Series|Biotech|Pharma|Fierce|BioSpace|Europe|First|Newly)$/i;
  return terms.filter(word => !generic.test(word)).map(word =>
    ["funding", word.toLowerCase(), size[1].replaceAll(",", ""), size[2][0].toLowerCase(), round[1].toLowerCase()].join("|"));
}

function storyKeys(row) {
  const url = safeUrl(row.url);
  if (!url) return [];
  const doi = (url.match(/(?:doi\.org\/|biorxiv\.org\/content\/)([^?#]+)/i)?.[1] ?? "")
    .replace(/v\d+$/i, "").toLowerCase();
  return [
    url.toLowerCase(),
    plain(row.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(),
    ...(doi ? [doi] : []),
    ...(row.cluster ? [row.cluster] : []),
    ...(row.entity ? [row.entity] : []),
    ...(row.industry ? financingKeys(row.title) : [])
  ].filter(Boolean).map(key => createHash("sha256").update(key).digest("hex"));
}

export function buildEdition({ biotech, radar, trials, feeds, date, previous }) {
  const notes = [];
  if (!biotech || biotech.date !== date) notes.push("The current Biotech Insights edition was unavailable at delivery. Recent material is dated below.");
  if (!radar || radar.date !== date) notes.push(radar ? "Vita Radar input is dated " + radar.date + "." : "Vita Radar was unavailable.");
  if (!trials) notes.push("ClinicalTrials.gov could not be checked for first-posted registrations.");
  if (!feeds.world && !feeds.policy) notes.push("The world news feeds were unavailable.");

  const articles = Object.values(biotech?.items ?? {});
  const radarItems = Object.values(radar?.items ?? {});
  const described = item => item.digest?.find(line => !newsletter.test(line)) ?? "";
  const score = item => (item.isNew ? 1 : 0);
  const leadIds = new Set(biotech?.clusters?.map(cluster => cluster.leadId));
  const news = [...articles.filter(item => !item.clusterId || !leadIds.size || leadIds.has(item.id)), ...(feeds.trade ?? [])];
  const regulation = select(news,
    item => (item.sourceKind === "regulatory" || fda.test(item.title)) && decision.test(item.title) &&
      !newsletter.test(item.digest?.[0] ?? ""),
    item => 4 * (item.sourceKind === "regulatory") + score(item), date)
    .map(item => {
      const regulatory = item.keyFacts?.regulatory ?? [];
      const action = regulatory.some(fact => fact.action === "accelerated approval") ? "Accelerated approval" :
        item.sourceKind === "regulatory" ? "FDA announcement" : "Reported by " + item.sourceName;
      const drug = item.keyFacts?.drugs?.[0]?.name;
      const indication = item.keyFacts?.indication;
      return { ...entry(item, described(item), action), cluster: item.clusterId,
        entity: drug && indication ? [drug, indication].join("|").toLowerCase() : undefined };
    });

  const clinical = select(news, item =>
    (item.sourceKind === "news" || item.sourceKind === "journal") && !fda.test(item.title) &&
    (item.keyFacts?.phase || /standard of care|practice guideline|randomi[sz]ed|head.to.head|phase [23]/i.test(item.title)) &&
    /trial|guideline|efficacy|survival|reduc|readout|safety|superior|inferior/i.test(item.title),
    item => 2 * (item.sourceKind === "journal") + 2 * aging.test(textOf(item)) + score(item), date)
    .map(item => entry(item, [...(item.digest ?? [])].sort((a, b) =>
      Number(/significan|confidence interval|\bCI\b|\bversus\b|\bcompared\b/i.test(b)) -
      Number(/significan|confidence interval|\bCI\b|\bversus\b|\bcompared\b/i.test(a))).slice(0, 2).join(" "), [
      item.keyFacts?.phase, item.sourceKind === "news" ? "Reported clinical evidence" : "Journal evidence"
    ].filter(Boolean).join(" · ")));

  const papers = select([...articles, ...radarItems], item =>
    ["journal", "preprint"].includes(item.sourceKind) && (genomics.test(item.title) ||
      (methods.test(item.title) && genomics.test(textOf(item)))),
    item => 4 * genomics.test(item.title) + 3 * methods.test(item.title) +
      2 * aging.test(textOf(item)) + 2 * (item.sourceKind === "journal") + score(item), date, 7)
    .map(item => {
      const classification = /review|perspective|editorial|comment/i.test(item.articleClass ?? "") ||
        /go to trial|a perspective|advances and challenges/i.test(item.title);
      const evidence = item.sourceKind === "preprint" ? "Preprint" :
        classification ? "Review or commentary" : "Journal publication";
      const finding = item.digest?.find(line =>
        /we (?:show|find|report|observed|found|identify|introduce)|(?:study|authors|results|data) (?:show|reveal|indicate|demonstrate)/i.test(line));
      return entry(item, finding ?? described(item), [evidence, methods.test(item.title) ? "Methods" : "",
        item.keyFacts?.evidenceLevel === "preclinical" ? "Preclinical" : ""].filter(Boolean).join(" · "));
    });

  const ai = select([...news, ...radarItems], item => biotechAI.test(item.title) ||
    (biotechAI.test(textOf(item)) && /model|predict|design|dataset|lab automation/i.test(item.title)),
    item => 4 * biotechAI.test(item.title) + 2 * methods.test(textOf(item)) + score(item), date, 4)
    .map(item => entry(item, described(item), item.sourceKind === "preprint" ? "Preprint" :
      item.sourceKind === "journal" ? "Research" : "Industry report"));

  const industry = select(news, item => !newsletter.test(item.title) && !fda.test(item.title) && !biotechAI.test(item.title) &&
    (item.sourceKind === "news" || !item.sourceKind) && business.test(item.title),
    item => 3 * /acqui|series [a-c]|spinout|founder|financ|licens/i.test(item.title) + score(item), date)
    .map(item => ({ ...entry(item, described(item)), cluster: item.clusterId, industry: true }));

  const deadlines = (radar?.countdown ?? []).filter(item => item.date >= date &&
    item.date <= shift(date, 21) && !unitedKingdom.test([item.programId, item.label, item.url].join(" ")))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(item => {
      const record = radarItems.find(candidate => candidate.opportunity?.programId === item.programId)?.opportunity;
      const step = record?.steps?.[record.nextStepIndex];
      const eligibility = record?.eligibility?.notes;
      return { title: item.label, url: safeUrl(step?.url || item.url || record?.url),
        source: "Vita Radar", date: "", repeat: true,
        meta: (item.kind !== "confirmed" ? "Projected · " : "") + item.displayWhen,
        detail: [step?.label || item.target, eligibility,
          item.needsVerification ? "Recheck deadline with organizer" : ""].filter(Boolean).join(". ") };
    });
  const career = select(radarItems, item => item.sourceKind !== "registry" &&
    !(/fellowship|scholarship|fellowships/i.test(item.title + " " + item.primaryLane) &&
      unitedKingdom.test(textOf(item) + " " + item.url)) && opportunity.test(item.title) &&
    funders.test(textOf(item)) && !/senior research associate|principal scientist|faculty position/i.test(item.title),
    item => 4 * /venture|investment|equity research|internship|post.bac/i.test(item.title) + score(item), date, 7)
    .map(item => entry(item, describeOpportunity(item), "Check eligibility and deadline on listing"));
  const programs = verifiedPrograms.filter(program =>
    program.verifiedOn <= date && date < program.lastDay);

  const globalNews = items => (items ?? [])
    .filter(item => !/live updates|our podcast|in pictures|quiz|football/i.test(item.title))
    .sort((a, b) => Number(geopolitics.test(textOf(b))) - Number(geopolitics.test(textOf(a))))
    .map(item => entry(item, described(item), item.sourceName === "UN News" ? "UN reporting" : "World news"));
  const world = globalNews(feeds.world);
  const policy = globalNews(feeds.policy);
  const global = [...world.slice(0, 1), ...policy.slice(0, 1), ...world.slice(1), ...policy.slice(1)];

  const sent = new Set(previous);
  const included = new Set();
  function block(heading, candidates, limit, fallback) {
    const rows = [];
    for (const item of candidates) {
      const keys = storyKeys(item);
      if (!keys.length || keys.some(key => included.has(key) || (!item.repeat && sent.has(key)))) continue;
      rows.push(item);
      keys.forEach(key => included.add(key));
      if (rows.length === limit) break;
    }
    return { heading, rows, fallback };
  }

  const sections = [
    block("FDA decisions and safety", regulation, 3, "No new FDA item selected."),
    block("Clinical evidence and standard of care", clinical, 2),
    block("New age-related trials", trials ?? [], 3, trials ? "No new relevant registry entry selected." : undefined),
    block("Epigenetics, functional genomics and single-cell methods", papers, 4),
    block("AI in biopharma", ai, 2),
    block("Biopharma, founders and deals", industry, 3),
    block("Career opportunities and deadlines", [...deadlines.slice(0, 2), ...career, ...programs], 4),
    block("World and policy", global, 2)
  ].filter(section => section.rows.length || section.fallback);
  return { date, sections, notes, sentKeys: [...included] };
}

function describeOpportunity(item) {
  const text = item.digest?.find(line => /deadline|open|eligible|intern|venture|apply|applicants/i.test(line));
  return text ?? item.digest?.[0] ?? "";
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export function render(edition) {
  const subject = "Daily Biotech & Vita Radar | " + edition.date;
  const text = [subject, ...edition.notes, ...edition.sections.map(section =>
    [section.heading, ...section.rows.map(row =>
      [row.title, [row.meta, row.source, row.date].filter(Boolean).join(" · "), row.detail, row.url].filter(Boolean).join("\n")),
      ...(!section.rows.length ? [section.fallback] : [])].join("\n\n"))].join("\n\n");
  const blocks = edition.sections.map(section =>
    '<section style="margin:0 0 26px"><h2 style="font-size:17px;border-bottom:1px solid #d5e2e1;padding-bottom:6px;color:#155e63">' + escapeHtml(section.heading) +
    "</h2>" + (section.rows.length ? section.rows.map(row =>
      '<article style="margin:0 0 16px"><strong><a style="color:#172f39" href="' + escapeHtml(row.url) + '">' +
      escapeHtml(row.title) + '</a></strong><div style="font-size:13px;color:#4c6770">' +
      escapeHtml([row.meta, row.source, row.date].filter(Boolean).join(" · ")) + "</div>" +
      (row.detail ? '<p style="margin:4px 0 0">' + escapeHtml(row.detail) + "</p>" : "") + "</article>").join("") :
      "<p>" + escapeHtml(section.fallback) + "</p>") + "</section>").join("");
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><title>' + escapeHtml(subject) +
    '</title><body style="background:#f1f6f6;color:#223641;font:15px/1.5 Arial,sans-serif;margin:0;padding:18px">' +
    '<main style="max-width:660px;margin:auto;padding:24px;background:#fff"><h1 style="margin:0;font-size:26px">Daily Biotech &amp; Vita Radar</h1>' +
    '<p style="margin:3px 0 20px;color:#4c6770">' + escapeHtml(edition.date) + "</p>" +
    edition.notes.map(note => '<p style="color:#634100">' + escapeHtml(note) + "</p>").join("") + blocks + "</main></body></html>";
  return { subject, text, html };
}

async function main() {
  const { values } = parseArgs({ options: {
    date: { type: "string" }, send: { type: "boolean" },
    output: { type: "string", default: ".preview" },
    "biotech-root": { type: "string", default: "data/digests" },
    "radar-root": { type: "string" }
  } });
  const today = eastern.format(new Date());
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(new Date());
  const date = values.date ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || shift(date, 0) !== date) throw new Error("Expected YYYY-MM-DD");
  if (values.send && today !== date) throw new Error("Live delivery is limited to today's edition in Eastern Time.");
  if (values.send && process.env.DIGEST_AUTOMATIC === "1" && Number(hour) < 9) {
    console.log("Skipping a delayed scheduled trigger before 9 a.m. Eastern.");
    return;
  }
  const state = "data/state/combined-mail";
  const receipt = join(state, date + ".json");
  if (values.send && existsSync(receipt)) {
    console.log("Combined digest already sent for " + date);
    return;
  }
  const previous = existsSync(state) ? readdirSync(state)
    .filter(file => basename(file, ".json") < date && basename(file, ".json") >= shift(date, -14))
    .flatMap(file => JSON.parse(readFileSync(join(state, file), "utf8")).keys ?? []) : [];
  const readRecent = root => {
    const file = [date, shift(date, -1), shift(date, -2)].map(day => digestPath(root, day)).find(existsSync);
    return file ? JSON.parse(readFileSync(file, "utf8")) : undefined;
  };
  const [radar, trials, feeds] = await Promise.allSettled([
    values["radar-root"] ? Promise.resolve(readRecent(values["radar-root"])) : radarDigest(date),
    newTrials(date), supplementalFeeds(date)
  ]);
  for (const result of [radar, trials, feeds]) {
    if (result.status === "rejected") console.warn(String(result.reason));
  }
  const edition = buildEdition({ biotech: readRecent(values["biotech-root"]), date, previous,
    radar: radar.value, trials: trials.value, feeds: feeds.value ?? {} });
  if (!edition.sections.some(section => section.rows.length)) throw new Error("No verified items available for the edition.");
  const mail = render(edition);
  if (!values.send) {
    mkdirSync(values.output, { recursive: true });
    writeFileSync(join(values.output, date + ".html"), mail.html);
    writeFileSync(join(values.output, date + ".txt"), mail.text);
    console.log(mail.subject + " preview generated");
    return;
  }

  const env = process.env;
  const required = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "MAIL_TO"];
  if (required.some(key => !env[key])) throw new Error("The existing Biotech Insights SMTP configuration is incomplete.");
  const port = Number(env.SMTP_PORT);
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 20000, socketTimeout: 30000
  });
  const messageId = "<combined-" + createHash("sha256").update(date).digest("hex").slice(0, 24) + "@biotech-insights.github.io>";
  const result = await transport.sendMail({ ...mail, from: env.MAIL_FROM, to: env.MAIL_TO, messageId });
  if (!result.accepted.length) throw new Error("SMTP did not accept the digest.");
  mkdirSync(dirname(receipt), { recursive: true });
  writeFileSync(receipt, JSON.stringify({ deliveredAt: new Date().toISOString(), keys: edition.sentKeys }) + "\n");
  console.log("SMTP accepted the combined digest for " + date);
}

if (process.argv[1] && basename(process.argv[1]) === "combined-digest.mjs") {
  main().catch(error => {
    if (error.code) console.error("Combined digest failed (" + error.code + ")");
    else console.error(error.message);
    process.exitCode = 1;
  });
}
