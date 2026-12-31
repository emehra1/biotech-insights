import { describe, expect, it } from "vitest";

// @ts-expect-error ESM script without declaration file
import { buildEdition, computeWaitUntil, render, selectTrials } from "../scripts/combined-digest.mjs";

const DATE = "2026-12-04";

function makeItem(overrides: Record<string, unknown>) {
  const id = String(overrides.id ?? Math.random().toString(36).slice(2, 10));
  return {
    id,
    title: "Placeholder title",
    url: `https://example.org/${id}`,
    canonicalUrl: `https://example.org/${id}`,
    sourceName: "Nature",
    sourceKind: "journal",
    publishedAt: "2026-12-03T12:00:00.000Z",
    firstSeenAt: "2026-12-04",
    isNew: true,
    articleClass: "research",
    digest: ["This study presents a mechanistic experimental framework with quantitative validation across human cells."],
    keyFacts: { evidenceLevel: "unknown" },
    score: 60,
    ...overrides,
  };
}

function makeTrial(overrides: Record<string, unknown> = {}) {
  const base = {
    identificationModule: {
      nctId: "NCT08000001",
      briefTitle: "A Study of ExampleDrug in Adults",
      officialTitle: "A Phase 2 Randomized Placebo-Controlled Study of ExampleDrug",
    },
    statusModule: {
      overallStatus: "NOT_YET_RECRUITING",
      studyFirstPostDateStruct: { date: "2026-12-02" },
    },
    sponsorCollaboratorsModule: {
      leadSponsor: { name: "Example Sponsor", class: "INDUSTRY" },
    },
    descriptionModule: {
      briefSummary: "Randomized interventional study in adults.",
    },
    conditionsModule: {
      conditions: ["Heart Failure"],
    },
    designModule: {
      phases: ["PHASE2"],
      enrollmentInfo: { count: 120, type: "ESTIMATED" },
      designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT", maskingInfo: { masking: "DOUBLE" } },
    },
    armsInterventionsModule: {
      armGroups: [
        { label: "Arm 1: Active drug", type: "EXPERIMENTAL" },
        { label: "Arm 2: Placebo", type: "PLACEBO_COMPARATOR" },
      ],
      interventions: [
        { type: "DRUG", name: "ExampleDrug" },
        { type: "DRUG", name: "Placebo" },
      ],
    },
    outcomesModule: {
      primaryOutcomes: [{ measure: "Change from baseline in clinical score", timeFrame: "24 weeks" }],
    },
    eligibilityModule: {
      stdAges: ["ADULT", "OLDER_ADULT"],
    },
  };
  return { protocolSection: { ...base, ...overrides } };
}

describe("combined-digest: Epigenetics, functional genomics and single-cell methods", () => {
  it("keeps high-signal epigenetics, functional genomics, and single-cell methods while rejecting low-selectivity noise", () => {
    const items = [
      // Should KEEP
      makeItem({
        id: "epiphr",
        sourceName: "Nature Methods",
        title: "Nondisruptive 3D profiling of combinations of epigenetic marks in single cells",
        url: "https://www.nature.com/articles/s41592-026-00001-1",
        canonicalUrl: "https://www.nature.com/articles/s41592-026-00001-1",
        digest: ["Epi-PHR is an imaging method that maps combinations of epigenetic marks at single genes while preserving 3D genome structure."],
      }),
      makeItem({
        id: "isompra",
        sourceName: "Nature Methods",
        title: "ISOMPRA enables the disambiguation of transcriptional and post-transcriptional effects of genetic variants",
        url: "https://www.nature.com/articles/s41592-026-00002-2",
        canonicalUrl: "https://www.nature.com/articles/s41592-026-00002-2",
        digest: ["ISOMPRA is a new method for assessing transcriptional and post-transcriptional effects of regulatory elements in a massively parallel reporter assay."],
      }),
      makeItem({
        id: "spacetag",
        sourceName: "bioRxiv",
        sourceKind: "preprint",
        title: "SPACE-Tag Enables High-Throughput Spatial Chromatin Profiling With CUT&Tag",
        url: "https://www.biorxiv.org/content/10.1101/2026.12.01.000001v1",
        canonicalUrl: "https://www.biorxiv.org/content/10.1101/2026.12.01.000001v1",
        digest: ["We present SPACE-Tag, a scalable spatial chromatin profiling assay combining CUT&Tag with spatial barcoding."],
      }),
      makeItem({
        id: "alphagenome",
        sourceName: "bioRxiv",
        sourceKind: "preprint",
        title: "AlphaGenome 2 predicts the direction, but rarely the presence, of allelic regulatory effects at neurodegenerative risk loci: a pre-specified evaluation",
        url: "https://www.biorxiv.org/content/10.1101/2026.12.03.000002v1",
        canonicalUrl: "https://www.biorxiv.org/content/10.1101/2026.12.03.000002v1",
        digest: ["From fine-mapped credible sets for Parkinson's and Alzheimer's disease, we evaluated AlphaGenome 2 on allelic regulatory effects."],
      }),

      // Should REJECT
      makeItem({
        id: "parasite",
        sourceName: "bioRxiv",
        sourceKind: "preprint",
        title: "Single-cell transcriptomics atlas of Echinococcus granulosus reveals germinative cell heterogeneity",
        digest: ["Cystic echinococcosis is a zoonotic parasitic disease caused by infection with Echinococcus granulosus."],
      }),
      makeItem({
        id: "venom",
        sourceName: "medRxiv",
        sourceKind: "preprint",
        title: "Single-cell profiling reveals venom-specific T-cells associated with tolerance during immunotherapy",
        digest: ["Background: Venom immunotherapy is well established, and here we profiled rare venom-specific T cells."],
      }),
      makeItem({
        id: "ebola",
        sourceName: "Cell",
        title: "RNA folding drives species-dependent host mRNA partitioning in Ebola virus condensates.",
        digest: ["Using MERFISH-based subcellular transcriptomics, we quantified cellular mRNA recruitment into Ebola virus condensates."],
      }),
      makeItem({
        id: "webserver",
        sourceName: "bioRxiv",
        sourceKind: "preprint",
        title: "SCapyNetworks: a web server for single-cell transcriptomics data analysis pipeline for inferring gene regulatory networks",
        digest: ["Analysis of scRNA-seq data through an interactive web server."],
      }),
      makeItem({
        id: "cml",
        sourceName: "medRxiv",
        sourceKind: "preprint",
        title: "Reduced serum carboxymethyllysine is independently associated with Alzheimer's disease",
        digest: ["Observational serum cohort measuring carboxymethyllysine in memory clinic patients."],
      }),
      makeItem({
        id: "preview",
        sourceName: "Cell",
        title: "Stepping (hi)stones: Charting a single-cell multiomic path toward understanding the human brain.",
        digest: ["In this issue of Cell, two single-cell multiomic atlases jointly profile transcription and histone modifications."],
      }),
      makeItem({
        id: "rice",
        sourceName: "Nature Genetics",
        title: "Root microbiota enhance rice salt tolerance via a specific bacterial metabolite",
        digest: ["This study reveals how a rice gene shapes the root microbiota to enhance salt tolerance."],
      }),
      makeItem({
        id: "magazine",
        sourceName: "Nature",
        articleClass: "news-comment",
        url: "https://www.nature.com/articles/d41586-026-09999-1",
        canonicalUrl: "https://www.nature.com/articles/d41586-026-09999-1",
        title: "Single-cell epigenetics news feature",
        digest: ["A magazine overview of single-cell epigenetics laboratories around the world."],
      }),
    ];

    const edition = buildEdition({
      biotech: { date: DATE, items: Object.fromEntries(items.map((i) => [i.id, i])), clusters: [] },
      radar: { date: DATE, items: {}, countdown: [] },
      trials: [],
      feeds: {},
      date: DATE,
      previous: [],
    });

    const sec = edition.sections.find((s: { heading: string }) => s.heading === "Epigenetics, functional genomics and single-cell methods");
    expect(sec).toBeDefined();
    const titles = sec.rows.map((r: { title: string }) => r.title);
    expect(titles).toContain("Nondisruptive 3D profiling of combinations of epigenetic marks in single cells");
    expect(titles).toContain("ISOMPRA enables the disambiguation of transcriptional and post-transcriptional effects of genetic variants");
    expect(titles).toContain("SPACE-Tag Enables High-Throughput Spatial Chromatin Profiling With CUT&Tag");
    expect(titles).toContain("AlphaGenome 2 predicts the direction, but rarely the presence, of allelic regulatory effects at neurodegenerative risk loci: a pre-specified evaluation");
    expect(titles).toHaveLength(4);
  });
});

describe("combined-digest: Aging biology and age-related diseases", () => {
  it("selects immune aging, clonal hematopoiesis, senescence, and brain aging papers while excluding sociology, comments, briefs, and RCTs", () => {
    const biotechItems = [
      // Should KEEP (including Europe PMC deposit lag: published 12 days ago, firstSeenAt today)
      makeItem({
        id: "gzmk",
        sourceName: "Immunity",
        publishedAt: "2026-11-22T12:00:00.000Z",
        firstSeenAt: "2026-12-04",
        title: "Granzyme K is a driver of age-related tissue remodeling and functional decline independently of age-associated immune dysfunction.",
        digest: ["We show that CD8+ T cell-derived Granzyme K drives age-related tissue remodeling and functional decline across organs."],
      }),
      makeItem({
        id: "chip",
        sourceName: "Developmental Cell",
        title: "The clonal landscape of human hematopoiesis throughout life.",
        digest: ["With aging, fitness-increasing somatic mutations acquired by hematopoietic stem cells lead to clonal expansion, a process called clonal hematopoiesis."],
      }),
      makeItem({
        id: "apoe",
        sourceName: "Nature Aging",
        url: "https://www.nature.com/articles/s43587-026-01283-z",
        canonicalUrl: "https://www.nature.com/articles/s43587-026-01283-z",
        title: "APOE genotype modulates glial responses and myelin homeostasis during aging",
        digest: ["Integrating glial single-cell RNA sequencing and cell-type-specific proteomics, this study reveals distinct effects of APOE on aging."],
      }),
      makeItem({
        id: "csf-primary",
        sourceName: "Nature Aging",
        url: "https://www.nature.com/articles/s43587-026-01270-4",
        canonicalUrl: "https://www.nature.com/articles/s43587-026-01270-4",
        title: "The aging human brain exhibits reduced hemodynamic and cerebrospinal fluid flow waves during sleep",
        digest: ["This work shows that cerebrospinal fluid flow during sleep is impaired in the aging human brain, before the onset of any neurological disorder, via neural and cerebrovascular mechanisms."],
      }),

      // Companion Research Briefing (should be DROPPED as duplicate of primary paper)
      makeItem({
        id: "csf-briefing",
        sourceName: "Nature Aging",
        url: "https://www.nature.com/articles/s43587-026-01296-8",
        canonicalUrl: "https://www.nature.com/articles/s43587-026-01296-8",
        title: "Aging disrupts sleep-driven brain fluid flow",
        digest: ["We show that cerebrospinal fluid (CSF), the liquid that surrounds and protects the brain, has reduced flow during sleep in the aging human brain via impaired blood vessel function."],
      }),
      // Comment (biotech has "In this Comment", radar has truncated copy — merged check must REJECT)
      makeItem({
        id: "wounds-comment",
        sourceName: "Nature Aging",
        url: "https://www.nature.com/articles/s43587-026-01294-w",
        canonicalUrl: "https://www.nature.com/articles/s43587-026-01294-w",
        title: "Decoding the role of cellular senescence in wounds",
        digest: [
          "Studies that involve the direct manipulation of senescent cells in wound models have yielded conflicting results.",
          "In this Comment, we systematically evaluate current studies on cellular senescence in wound healing.",
        ],
      }),
      // Stub Research Highlight (digest === title)
      makeItem({
        id: "stub",
        sourceName: "Nature Aging",
        title: "Bone force loading extends lifespan in mice",
        digest: ["Bone force loading extends lifespan in mice"],
      }),
      // Sociology / Policy
      makeItem({
        id: "social",
        sourceName: "Nature Aging",
        title: "Social isolation, community leisure engagement and the social determinants of healthy aging",
        digest: ["Authors highlight that community engagement can reduce social isolation and improve healthy aging."],
      }),
      // Clinical trial paper (belongs in Clinical evidence, not Aging biology)
      makeItem({
        id: "rct",
        sourceName: "The Lancet",
        title: "Cardiovascular outcomes with survodutide in adults with obesity: a double-blind, randomised, placebo-controlled, phase 3 trial.",
        digest: ["This double-blind, randomised, placebo-controlled, phase 3 trial evaluated cardiovascular outcomes in adults with obesity."],
      }),
      // False-positive T cell longevity in chronic infection
      makeItem({
        id: "tox",
        sourceName: "Immunity",
        title: "The transcription factor TOX maintains stemness circuits that sustain longevity and multipotency of progenitor CD4+ T cells in chronic infection.",
        digest: ["We examined how TOX impacts progenitor CD4+ T cells during chronic viral infection."],
      }),
      // Cystic fibrosis false-positive fibrosis
      makeItem({
        id: "cf",
        sourceName: "The Lancet Respiratory Medicine",
        title: "Stopping nebulised mucoactive therapy in people with cystic fibrosis: a multicentre trial.",
        digest: ["A registry-based study of mucoactive therapy in cystic fibrosis."],
      }),
    ];

    const radarItems = [
      makeItem({
        id: "wounds-radar-copy",
        sourceName: "Nature Aging",
        url: "https://www.nature.com/articles/s43587-026-01294-w",
        canonicalUrl: "https://www.nature.com/articles/s43587-026-01294-w",
        title: "Decoding the role of cellular senescence in wounds",
        digest: ["Studies that involve the direct manipulation of senescent cells in wound models have yielded conflicting results."],
      }),
    ];

    const edition = buildEdition({
      biotech: { date: DATE, items: Object.fromEntries(biotechItems.map((i) => [i.id, i])), clusters: [] },
      radar: { date: DATE, items: Object.fromEntries(radarItems.map((i) => [i.id, i])), countdown: [] },
      trials: [],
      feeds: {},
      date: DATE,
      previous: [],
    });

    const sec = edition.sections.find((s: { heading: string }) => s.heading === "Aging biology and age-related diseases");
    expect(sec).toBeDefined();
    const titles = sec.rows.map((r: { title: string }) => r.title);
    expect(titles).toHaveLength(4);
    expect(new Set(titles)).toEqual(new Set([
      "Granzyme K is a driver of age-related tissue remodeling and functional decline independently of age-associated immune dysfunction.",
      "The clonal landscape of human hematopoiesis throughout life.",
      "APOE genotype modulates glial responses and myelin homeostasis during aging",
      "The aging human brain exhibits reduced hemodynamic and cerebrospinal fluid flow waves during sleep",
    ]));

    const mail = render(edition);
    expect(mail.html).toContain("Aging biology and age-related diseases");
    expect(mail.text).toContain("Granzyme K");
  });

  it("keeps aging-linked clonal hematopoiesis cancer biology while dropping unrelated oncology papers", () => {
    const items = [
      makeItem({
        id: "tet2-aging",
        sourceName: "bioRxiv",
        sourceKind: "preprint",
        title: "Tet2-Clonal Hematopoiesis Promotes Whereas Dnmt3a-CH Inhibits Breast Cancer Progression During Aging",
        digest: ["We show that Tet2-mutant clonal hematopoiesis alters macrophage remodeling and accelerates tumor progression during aging in vivo."],
      }),
      makeItem({
        id: "unrelated-breast",
        sourceName: "Nature Cancer",
        title: "Targeted CDK4/6 therapy resistance in metastatic breast cancer",
        digest: ["A preclinical mechanistic study of drug resistance in breast cancer models."],
      }),
    ];
    const edition = buildEdition({
      biotech: { date: DATE, items: Object.fromEntries(items.map((i) => [i.id, i])), clusters: [] },
      radar: { date: DATE, items: {}, countdown: [] },
      trials: [],
      feeds: {},
      date: DATE,
      previous: [],
    });
    const sec = edition.sections.find((s: { heading: string }) => s.heading === "Aging biology and age-related diseases");
    expect(sec.rows.map((r: { title: string }) => r.title)).toEqual([
      "Tet2-Clonal Hematopoiesis Promotes Whereas Dnmt3a-CH Inhibits Breast Cancer Progression During Aging",
    ]);
  });
});

describe("combined-digest: New age-related trials selectivity", () => {
  it("keeps high-signal therapeutic and geroscience trials and rejects PK, device, behavioral, workflow, and generic obesity/T2D noise", () => {
    const studies = [
      // KEEP: IL-1 blockade in HF (also verifies placebo stripped from intervention & Arm prefix stripped from comparator)
      makeTrial({
        identificationModule: {
          nctId: "NCT08000001",
          briefTitle: "Interleukin-1 Blockade in Heart Failure",
          officialTitle: "A Phase 2 Randomized Placebo-Controlled Study of IL-1 Blockade in Heart Failure",
        },
        sponsorCollaboratorsModule: { leadSponsor: { name: "Academic Medical Center", class: "OTHER" } },
        descriptionModule: { briefSummary: "Randomized study testing IL-1 blockade in older adults with heart failure." },
        armsInterventionsModule: {
          armGroups: [
            { label: "Arm 1: Active drug", type: "EXPERIMENTAL" },
            { label: "Arm 2: Placebo", type: "PLACEBO_COMPARATOR" },
          ],
          interventions: [
            { type: "DRUG", name: "Goflikicept" },
            { type: "DRUG", name: "Goflikicept-matching placebo" },
          ],
        },
        outcomesModule: { primaryOutcomes: [{ measure: "Change from baseline in hsCRP", timeFrame: "12 weeks" }] },
      }),
      // KEEP: GSK CKD trial where Condition is generic "Kidney Disease" but title specifies CKD
      makeTrial({
        identificationModule: {
          nctId: "NCT08014435",
          briefTitle: "A Study to Evaluate the Efficacy and Safety of Efimosfermin Alfa in Adults With Chronic Kidney Disease (CKD)",
        },
        sponsorCollaboratorsModule: { leadSponsor: { name: "GlaxoSmithKline", class: "INDUSTRY" } },
        conditionsModule: { conditions: ["Kidney Disease"] },
        designModule: {
          phases: ["PHASE2"],
          enrollmentInfo: { count: 720, type: "ESTIMATED" },
          designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" },
        },
        armsInterventionsModule: {
          armGroups: [{ label: "Part A: Placebo", type: "PLACEBO_COMPARATOR" }],
          interventions: [{ type: "DRUG", name: "Efimosfermin Alfa" }, { type: "DRUG", name: "Placebo" }],
        },
      }),
      // KEEP: Phase 3 autologous cell therapy in Parkinson's Disease
      makeTrial({
        identificationModule: {
          nctId: "NCT08001721",
          briefTitle: "A Study to Evaluate the Efficacy and Safety of Sasineprocel in Participants With Parkinson's Disease",
        },
        sponsorCollaboratorsModule: { leadSponsor: { name: "Aspen Neuroscience", class: "INDUSTRY" } },
        conditionsModule: { conditions: ["Parkinson Disease"] },
        designModule: {
          phases: ["PHASE3"],
          enrollmentInfo: { count: 160, type: "ESTIMATED" },
          designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" },
        },
        armsInterventionsModule: {
          armGroups: [{ label: "Sham Surgery", type: "SHAM_COMPARATOR" }],
          interventions: [{ type: "BIOLOGICAL", name: "Sasineprocel" }],
        },
      }),

      // REJECT: Device / formulation comparison in healthy overweight people
      makeTrial({
        identificationModule: {
          nctId: "NCT08016762",
          briefTitle: "A Study in Healthy People or People With Overweight or Obesity Who Are Otherwise Healthy to Compare 3 Formulations of Survodutide",
        },
        conditionsModule: { conditions: ["Healthy", "Obesity"] },
        designModule: { phases: ["PHASE1"], enrollmentInfo: { count: 30 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
      }),
      // REJECT: Birth control DDI / gastric emptying
      makeTrial({
        identificationModule: {
          nctId: "NCT08005556",
          briefTitle: "How Injectable Zenagamtide Works With Birth Control Pills and Emptying of the Stomach",
        },
        conditionsModule: { conditions: ["Obesity"] },
        designModule: { phases: ["PHASE1"], enrollmentInfo: { count: 44 }, designInfo: { allocation: "NA", primaryPurpose: "TREATMENT" } },
      }),
      // REJECT: [14C] mass balance in healthy participants
      makeTrial({
        identificationModule: {
          nctId: "NCT08000616",
          briefTitle: "Mass Balance Study of [14C] LPM526000133 in Healthy Participants",
        },
        conditionsModule: { conditions: ["Alzheimer's Disease Psychosis"] },
        designModule: { phases: ["PHASE1"], enrollmentInfo: { count: 6 }, designInfo: { primaryPurpose: "TREATMENT" } },
      }),
      // REJECT: Behavioral exercise intervention
      makeTrial({
        identificationModule: {
          nctId: "NCT08017074",
          briefTitle: "Community-Partnered Multimodal Interventions to Improve Health Outcomes of Frailty",
        },
        conditionsModule: { conditions: ["Frailty"] },
        designModule: { phases: ["PHASE2"], enrollmentInfo: { count: 100 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "SUPPORTIVE_CARE" } },
        armsInterventionsModule: {
          armGroups: [{ label: "Control", type: "NO_INTERVENTION" }],
          interventions: [{ type: "BEHAVIORAL", name: "Structured Exercise Intervention" }],
        },
      }),
      // REJECT: Generic fixed-dose heart failure polypill vs usual care
      makeTrial({
        identificationModule: {
          nctId: "NCT08017568",
          briefTitle: "A Study to Compare Heart Failure Medicines in One Combined Pill With Usual Care.",
        },
        conditionsModule: { conditions: ["Heart Failure"] },
        designModule: { phases: ["PHASE3"], enrollmentInfo: { count: 1160 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
      }),
      // REJECT: Pure weight-loss Phase 3 without organ outcome or differentiated mechanism
      makeTrial({
        identificationModule: {
          nctId: "NCT08016073",
          briefTitle: "Phase 3 Study of MWN109 Tablet in Participants With Overweight or Obesity",
        },
        sponsorCollaboratorsModule: { leadSponsor: { name: "Example Pharma", class: "INDUSTRY" } },
        conditionsModule: { conditions: ["Obesity"] },
        designModule: { phases: ["PHASE3"], enrollmentInfo: { count: 900 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
        outcomesModule: { primaryOutcomes: [{ measure: "Percentage change in body weight", timeFrame: "36 weeks" }] },
      }),
      // REJECT: Completed Phase 4 trial
      makeTrial({
        identificationModule: { nctId: "NCT08013967", briefTitle: "Phase 4 Post-Marketing Study in Heart Failure" },
        statusModule: { overallStatus: "COMPLETED", studyFirstPostDateStruct: { date: "2026-12-01" } },
        designModule: { phases: ["PHASE4"], enrollmentInfo: { count: 200 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
      }),
    ];

    const selected = selectTrials(studies);
    expect(selected.map((t: { url: string }) => t.url)).toEqual([
      "https://clinicaltrials.gov/study/NCT08014435",
      "https://clinicaltrials.gov/study/NCT08000001",
      "https://clinicaltrials.gov/study/NCT08001721",
    ]);
    expect(selected[0].detail).toContain("Intervention: Efimosfermin Alfa");
    expect(selected[0].detail).toContain("Comparator: Placebo");
    expect(selected[1].detail).toContain("Intervention: Goflikicept");
    expect(selected[1].detail).not.toContain("matching placebo");
    expect(selected[1].detail).not.toContain("Arm 2:");
  });

  it("deduplicates twin trials from the same sponsor and drug in buildEdition", () => {
    const t1 = makeTrial({
      identificationModule: { nctId: "NCT08009001", briefTitle: "Phase 3 Study of DrugX in Heart Failure" },
      sponsorCollaboratorsModule: { leadSponsor: { name: "Acme Bio", class: "INDUSTRY" } },
      designModule: { phases: ["PHASE3"], enrollmentInfo: { count: 2000 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
      armsInterventionsModule: {
        armGroups: [{ label: "Placebo", type: "PLACEBO_COMPARATOR" }],
        interventions: [{ type: "DRUG", name: "DrugX" }],
      },
    });
    const t2 = makeTrial({
      identificationModule: { nctId: "NCT08009002", briefTitle: "Phase 2 Study of DrugX in Heart Failure Biomarkers" },
      sponsorCollaboratorsModule: { leadSponsor: { name: "Acme Bio", class: "INDUSTRY" } },
      designModule: { phases: ["PHASE2"], enrollmentInfo: { count: 120 }, designInfo: { allocation: "RANDOMIZED", primaryPurpose: "TREATMENT" } },
      armsInterventionsModule: {
        armGroups: [{ label: "Placebo", type: "PLACEBO_COMPARATOR" }],
        interventions: [{ type: "DRUG", name: "DrugX" }],
      },
    });

    const edition = buildEdition({
      biotech: { date: DATE, items: {}, clusters: [] },
      radar: { date: DATE, items: {}, countdown: [] },
      trials: selectTrials([t1, t2]),
      feeds: {},
      date: DATE,
      previous: [],
    });
    const sec = edition.sections.find((s: { heading: string }) => s.heading === "New age-related trials");
    expect(sec.rows).toHaveLength(1);
    expect(sec.rows[0].title).toBe("Phase 3 Study of DrugX in Heart Failure");
  });
});

describe("combined-digest: 8:00 a.m. Eastern precision wait gate", () => {
  it("computes wait durations accurately across both EST (winter) and EDT (summer)", () => {
    // 2026-12-30 07:58:15 EST === 12:58:15 UTC
    expect(computeWaitUntil(new Date("2026-12-30T12:58:15Z"), "08:00")).toEqual({
      status: "wait",
      waitMs: 105_000,
    });
    // 2026-12-30 07:13:00 EST === 12:13:00 UTC (47 min before 8:00 a.m.)
    expect(computeWaitUntil(new Date("2026-12-30T12:13:00Z"), "08:00")).toEqual({
      status: "wait",
      waitMs: 47 * 60_000,
    });
    // 2026-07-15 07:55:00 EDT === 11:55:00 UTC (5 min before 8:00 a.m. EDT)
    expect(computeWaitUntil(new Date("2026-07-15T11:55:00Z"), "08:00")).toEqual({
      status: "wait",
      waitMs: 5 * 60_000,
    });
    // Exactly 8:00:00 EST and after 8:00 a.m. EDT -> send immediately
    expect(computeWaitUntil(new Date("2026-12-30T13:00:00Z"), "08:00")).toEqual({
      status: "ready",
      waitMs: 0,
    });
    expect(computeWaitUntil(new Date("2026-07-15T12:23:00Z"), "08:00")).toEqual({
      status: "ready",
      waitMs: 0,
    });
    // 04:10:00 EST (delayed previous-day run) -> too early, skip rather than send at 4 a.m.
    expect(computeWaitUntil(new Date("2026-12-30T09:10:00Z"), "08:00").status).toBe("too-early");
  });
});
