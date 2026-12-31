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
const aging = /\b(?:age.related|aging|ageing|senescen\w*|frailty|dementia|alzheimer\w*|parkinson\w*|neurodegenerat\w*|cardiometabolic|cardiovascular|atherosclero\w*|heart failure|obesity|diabet\w*|sarcopenia|osteoporos\w*|macular degeneration|chronic kidney disease|MASH|NASH|fibrosis)\b/i;
const pediatric = /\b(?:pediatric|paediatric|children|adolescents?|infants?|neonat\w*)\b|years of age who have/i;
const biotechAI = /\b(?:artificial intelligence|machine learning|deep learning|foundation models?|generative AI|AI.driven|AI.powered|AI.discovery|AI.platform|AI model|automated lab|lab automation)\b/i;
const business = /\b(?:acqui\w+|spinout|founder|series [a-e]|financ\w+|licens\w+|partner\w*|layoffs?|restructur\w+|pipeline|trial|IPO|deal|M&A|commercial\w+)\b/i;
const opportunity = /fellowship|scholarship|post.bac|internship|research assistant|research associate|venture fellow|investment analyst|equity research|competitive intelligence|business development|accelerator|seed fund|application|abstract submission|scientist training|physician.scientist/i;
const unitedKingdom = /\b(?:rhodes|marshall scholarship|gates cambridge|churchill scholarship|fulbright (?:uk|united kingdom)|wellcome|united kingdom|UK|Oxford|Cambridge,? (?:England|UK)|London|Edinburgh|Manchester|Glasgow)\b|\.ac\.uk\b|\.gov\.uk\b/i;
const funders = /biotech|life sciences|healthcare|biopharma|pharma|genomic|translational|academia|research|scientist|medicine|clinical|hertz|h[kh]mi|gilliam|NIH|p\.?\s*d\.? soros|schmidt|nucleate|activate/i;
const newsletter = /want to stay on top|sign up for (?:our|the) newsletter|welcome to (?:the|this)|^(?:fierce pharma asia|biotech news today|the morning readout)/i;
const geopolitics = /\b(?:war|election|parliament|supreme court|sanctions|economic|trade|tariffs?|ceasefire|health care|healthcare|climate|migration|displaced|united nations|humanitarian)\b/i;

/* ---- Academic paper hygiene & journal tiers ---- */
const springerMagazineDoi = /(?:^|[/:])d\d{5}-\d{2,4}-/i;
const newsroomJournalSource = /^Science \(News\)|News & Analysis/i;
const nonResearchTitle = /^\s*(?:author correction|publisher correction|correction|corrigend(?:um|a)|errat(?:um|a)|retraction|withdrawn|editorial|correspondence|comment(?:ary)?|news\s*(?:&|and)\s*views|matters arising|reply to|book review|obituary|top ten news|eleven clinical trials|sociological aspects|social factors shape health)\b|[—–-]\s*reply\s*$/i;
const nonResearchDigest = /\b(?:in this (?:comment|special issue|news\s*(?:&|and)\s*views|editorial|correspondence|viewpoint)|in this issue of\b|here we advocate|this review shows how coverage|and colleagues now (?:show|report|reveal|demonstrate|identify|link|find|uncover|provide))\b/i;
const reviewClass = /\b(?:review|perspective|comment(?:ary)?|editorial|viewpoint)\b/i;
const nonMammalianAgri = /\b(?:rice|wheat|maize|arabidopsis|soybean|crop|root microbiota|planthopper|stem rust|pig pan-genome|dairy cows?|cattle|bovine|avifauna|cichlid|danionella|zebrafish|teleost|bombyx|silkworm|pantry moth|plodia|echinococcus|plasmodium|trypanosoma|leishmania|schistosoma|parasit(?:e|ic)|budding yeast|saccharomyces|fission yeast|schizosaccharomyces)\b/i;
const clinicalTrialPaper = /\b(?:randomi[sz]ed (?:clinical |controlled )?trial|phase [1234][ab]? (?:trial|study)|double-blind|placebo-controlled|open-label|non-inferiority|post hoc analysis|target trial emulation|protocol for a|systematic review|network meta-analysis|releases guidance|clinical practice guideline)\b/i;

const methodsFlagshipJournals = new Set([
  "Nature Methods", "Nature Genetics", "Nature Biotechnology", "Nature",
  "Cell", "Science", "Molecular Cell", "Nature Chemical Biology",
  "Cell Stem Cell", "Nature Cell Biology", "Nature Biomedical Engineering"
]);
const agingFlagshipJournals = new Set([
  "Nature Aging", "Nature", "Cell", "Science", "Immunity", "Science Immunology",
  "Cell Stem Cell", "Cell Metabolism", "Nature Genetics", "Nature Medicine",
  "Nature Metabolism", "Nature Cell Biology", "Neuron", "Developmental Cell",
  "Science Translational Medicine", "Molecular Cell", "Nature Biomedical Engineering"
]);
const topAgingPriorityJournals = new Set([
  "Nature Aging", "Nature", "Cell", "Science", "Immunity", "Science Immunology", "Cell Stem Cell"
]);

/* ---- Epigenetics, functional genomics & single-cell methods ---- */
const epigeneticsCore = /\b(?:dna methylation|methylom\w*|scmethyl\w*|5-?mc|5-?hmc|cpg methylation|bisulfite|em-seq|taps|epigenom\w*|epigenetic (?:edit\w*|program\w*|inherit\w*|reprogram\w*|mark\w*|heterogeneit\w*|landscape\w*|rheostat|regulat\w*|mechanis\w*|state\w*|drift)|chromatin(?: accessibility| architect\w*| state\w*| fold\w*| context| disrupt\w*| remodel\w*| profil\w*| landscape\w*| signature\w*| domain\w*| ensemble\w*| loop\w*)?|nucleosom\w*|histone (?:modif\w*|mark\w*|acetyla\w*|hyperacetyla\w*|methyla\w*|chaperone)|heterochromatin|3d genome|topologically associating domain|tad\b|loop extrusion|ctcf|cohesin|enhancer(?:[ -]promoter|\w*)|super-?enhancer|cis-regulatory|regulatory (?:grammar|syntax|element\w*|variant\w*|circuit\w*|program\w*)|pioneer (?:factor|transcription)|transposable element\w*)\b/i;
const funcGenomicsCore = /\b(?:functional genomic\w*|perturb-?seq|single-cell crispr|crispr(?:i|a)? screen\w*|genome-wide crispr|saturation genome editing|massively parallel reporter|mpra\b|isompra|variant-to-(?:enhancer|gene|function)|non-?coding variant\w*|allelic regulatory|regulatory variant\w*|single-cell eqtl|caqtl|pqtl|sqtl|\beqtl\b|\bqtl mapping|fine-?mapping|colocali[sz]ation|gene regulatory network\w*|perturbation (?:predict\w*|model\w*|response\w*|screen\w*)|virtual knock-?out|in silico perturbation|sequence-to-(?:function|distribution|expression|activity)|regulatory grammar|dependency-syntax)\b/i;
const singleCellSpatialCore = /\b(?:single-?cell|single-?nucleus|single-?molecule|single human cells?|scrna-?seq|snrna-?seq|scatac-?seq|snatac-?seq|atac-?seq|cut&tag|cut&run|multi-?omic\w*|scmultiomic\w*|spatial (?:transcriptom\w*|epigenom\w*|chromatin|multi-?omic\w*|proteom\w*|omic\w*)|merfish|seqfish|cell atlas|lineage trac\w*|molecular record\w*|recordanelle\w*|nascent rna-?seq|combinatorial indexing)\b/i;
const wetLabMethodSignal = /\b(?:(?:perturb|em|methyl|superb|tres|scbiopsy|nanonasc|tribo)-seq\b|nascent rna-?seq|cut&tag|cut&run|abcfish|epi-phr|space-tag|tres-seq|isompra|recordanelle\w*|microgel|combinatorial indexing|nondisruptive 3d|in situ (?:profil\w*|transcription|captur\w*)|temporal single-?cell|joint single-?cell|co-profil\w*|nanobody-based histone|epigenome edit\w*|programmable epigen\w*|epigenetic programming|single-molecule (?:chromatin|visualization|methyl\w*)|multiplexed,?\s*single-(?:cell|molecule)|single-cell transfer rna|single-cell full-length|saturation genome editing|bcr-merfish|transa-merfish)\b/i;
const methodCreationDigest = /\b(?:introduc\w*|develop\w*|present\w*|report\w*|engineer\w*|propos\w*|enables?)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+|novel\s+|scalable\s+|deep\s+|computational\s+|probabilistic\s+|imaging\s+|temporal\s+|long-read\s+|multiplexed\s+)?(?:method|framework|platform|tool|assay|workflow|algorithm|model|technology|approach)|(?:is|as)\s+a\s+(?:new\s+|novel\s+|scalable\s+|highly\s+\w+\s+|deep\s+|computational\s+|imaging\s+)?(?:method|framework|platform|tool|assay|model|technology)|learns spatial priors|integrates bulk.*single-?cell/i;
const compMethodSignal = /\b(?:framework|algorithm|probabilistic|generative model\w*|flow-based|count-based model\w*|mixed model|information-theoretic|bayesian|autoencoder|benchmark(?:ing)?|systematic evaluation|pre-specified evaluation|measurement allocation|limits of transfer|zero-shot virtual|3d (?:tissue alignment|single-cell atlas reconstruction|reconstruction)|segmentation-driven|differential testing|domain detection|sub-gene-level quantification|sequence-to-(?:distribution|function)|variant effect prediction|fine-?mapping|e?qtl (?:mapping|analysis)|causal reach|multiomic velocities|spatial priors)\b/i;
const genomicsBullseye = /\b(?:dna methylation|methylom\w*|scmethyl\w*|epigenom\w* edit\w*|epigenetic programming|single-molecule chromatin|spatial chromatin|cut&tag|cut&run|atac-?seq|snatac|scatac|3d genome|enhancer(?:[ -]promoter)?|super-?enhancer|regulatory (?:grammar|syntax)|dependency-syntax|perturb-?seq|single-cell crispr|saturation genome editing|mpra\b|isompra|variant-to-(?:enhancer|gene|function)|allelic regulatory|alphagenome|single-cell eqtl|caqtl|fine-?mapping|chromatin accessibility|nucleosom\w*|recordanelle\w*|epi-phr|space-tag|tres-seq|superb-seq|scbiopsy-seq|nanonasc-seq)\b/i;
const genomicsNoiseExclude = /\b(?:web server|biomarker panel|risk nomogram|distinguishing benign and malignant|cancer detection and classification|prognostic (?:signature|immune ecosystem)|text embeddings?|predicts sensitivity to|sensitivity to apoptosis|allogeneic car|safety, activity, and multi-omics|via single-cell rna sequencing|using single-cell rna sequencing|airway-associated cd4|metal-induced hypersensitivity|venom-specific|venom immunotherapy|spinal cord injury|urothelial carcinoma|head and neck cancer|small cell lung cancer|pulmonary nodules|childhood brain tumors|brain radiation|maternal (?:blood|vitamin|histone)|gestational duration|family stress|material hardship|parenting|alcohol-induced|astrovirus|ebola|viral condensates|dengue|zika|herpes|tinnitus|covid-19|sars-cov-2|influenza a virus|h5n1|oocyte meiosis|maternal histone|endometriosis|suicidality|synovium infrapatellar fat pad|colorectal cancer liver metastases|placental formation)\b/i;
const methods = /\b(?:single-?cell|single-?molecule|multi-?omic|microgel|sample index|methylom|footprint|benchmark|regulatory grammar|sequence-to-(?:function|distribution)|crispr screen|perturb-?seq|mpra|cut&tag|atac-?seq|spatial (?:transcriptom|epigenom|chromatin|omic))\b/i;

/* ---- Aging biology & age-related diseases (tuned to immune aging, epigenetic drift, senescence, clonal dynamics, brain/cardiometabolic aging) ---- */
const immuneAgingCore = /\b(?:inflammaging|immunosenescen\w*|immune aging|immune ageing|aged (?:immunity|immune|t cells?|nk cells?|macrophages?|microglia|hematopoi\w*)|thymic (?:involution|regeneration|rejuvenation|output)|thymus-seeding|thymectomy|clonal hematopoiesis|tet2|dnmt3a|asxl1|hematopoietic stem cell.*(?:aging|ageing|lifespan)|clonal landscape of human hematopoiesis|myeloid bias|cd8\+?\s*t cell.*(?:aging|ageing|dysfunction|exhaustion)|t cell (?:exhaustion|dysfunction|rejuvenation).*(?:ag(?:e|ing|eing)|chronic|systemic inflammation)|granzyme k|senescence immunosurveillance|immune surveillance.*ag(?:e|ing|eing)|oncogenic surveillance|nk cell.*ag(?:e|ing|eing)|nlrp3|il-1\s*β|il-1beta|il-6 (?:signaling|inhibition|receptor)|macrophage.*(?:aging|ageing|osteoarthritis|amyloid|fibrosis|senescen)|microgli\w*.*(?:aging|ageing|alzheimer|neurodegenerat|amyloid|tau|myelin)|innate immune memory.*nad\+|bone marrow-derived microglia|type 2 immunity.*aging)\b/i;
const coreAgingBiology = /\b(?:aging|ageing|(?:human|organismal|healthy|mouse|mammalian)?\s*longevity(?!\s+(?:and\s+\w+\s+)?of\s+(?:progenitor|memory|plasma|effector|naive|cd[48]|t|b|car)\b)|healthspan|lifespan|geroscien\w*|geroprotect\w*|cellular senescence|senescent cell\w*|senolyt\w*|senomorph\w*|senescence-associated|\bsasp\b|epigenetic (?:clock|aging|ageing|reprogramming)|partial reprogramming|yamanaka|biological age|organ aging clock\w*|aging clock\w*|somatic mutation.*ag(?:e|ing|eing)|mitochondrial (?:mutation|nucleoid|dysfunction).*(?:aging|ageing)|nad\+.*(?:aging|ageing)|proteostasis.*ag(?:e|ing|eing)|autophagy.*ag(?:e|ing|eing)|telomere.*ag(?:e|ing|eing)|brain aging|brain ageing|cardiac aging|vascular aging|endothelial.*aging|skeletal muscle aging|muscle aging|kidney aging|hypothalam\w*.*(?:aging|ageing)|transposable elements?.*aging|myelin homeostasis.*aging|delays aging|extends lifespan|healthy aging|cross-sectional analysis of aging|adult aging)\b/i;
const epigeneticClockAging = /\b(?:epigenetic (?:clock|aging|ageing|reprogramming)|partial reprogramming|yamanaka|biological age|organ aging clock\w*|aging clock\w*|somatic mutation.*ag(?:e|ing|eing)|mitochondrial mutation.*aging|trans-regulatory architecture in the aging|multi-?omic.*(?:brain aging|aging)|single-?cell.*(?:aging|ageing)|proteomic.*(?:aging|ageing)|chromatin.*(?:aging|ageing)|transposable elements?.*aging|clonal landscape of human hematopoiesis)\b/i;
const hallmarkAgingSignal = /\b(?:cellular senescence|senescent cell\w*|senolyt\w*|senomorph\w*|senescence-associated|\bsasp\b|senescence|proteostasis|protein insolubility|mitochondri\w*|nad\+|autophagy|lysosom\w*|telomer\w*|geroprotect\w*|geroscien\w*|lifespan|healthspan|delays aging|stem cell.*(?:aging|ageing)|extracellular matrix.*aging|fibrosis)\b/i;
const ageRelatedDiseaseCore = /\b(?:alzheimer(?:'|’)?s?|parkinson(?:'|’)?s?|dementia|neurodegenerat\w*|amyotrophic lateral sclerosis|\bals\b|frontotemporal dementia|lewy body|tau(?:opathy| pathology| vulnerability| fibrils| monomers)?|amyloid-?(?:beta|β)|apoe[234]?|atherosclero\w*|coronary artery disease|coronary heart disease|heart failure|hfpef|cardiometabolic|sarcopenia|frailty|osteoarthritis|osteoporosis|macular degeneration|geographic atrophy|idiopathic pulmonary fibrosis|organ fibrosis|bone marrow fibrosis|myelofibrosis|metabolic dysfunction-associated steatohepatitis|\bmash\b|\bmasld\b|chronic kidney disease|diabetic kidney disease|vascular amyloid|blood-brain barrier.*alzheimer|huntington(?:'|’)?s?)\b/i;
const mechanisticAgingSignal = /\b(?:mechanis\w*|pathway\w*|circuit\w*|axis|remodel\w*|reprogram\w*|homeostasis|senescen\w*|inflamm\w*|immune|macrophage\w*|microgli\w*|t cell\w*|nk cell\w*|stem cell\w*|progenitor\w*|hematopoi\w*|clonal|chromatin|epigenet\w*|transcriptom\w*|proteom\w*|multi-?omic\w*|single-?cell|single-?nucleus|spatial|mitochondri\w*|lysosom\w*|proteostasis|autophagy|ferroptosis|extracellular vesicle\w*|mitovesicle\w*|synap\w*|myelin|blood-brain barrier|endotheli\w*|fibroblast\w*|stromal|extracellular matrix|genetic driver\w*|genetic risk|risk loc(?:i|us)|mendelian randomi[sz]ation|qtl|crispr|in vivo|mouse model\w*|primate|ipsc|organoid|geroprotect\w*|senolyt\w*|lifespan|healthspan|aging clock\w*|cerebrospinal fluid flow)\b/i;
const agingNoiseExclude = /\b(?:social determinants?|social factors?|social isolation|community leisure|productive aging|cumulative disadvantage|care system|long-term care|sociological|population aging|environmental health resilience|green spaces|climate-resilient|census tracts?|neighborhood|geographic disparities|reperfusion service|childhood poverty|material hardship|parenting|family stress|quality of life in older age|generational gains|sleep-medication|plant- and animal-based protein|exercise prescription|smartphone-based|remote auditory|patient-reported health outcomes|transfer learning.*older adults|memory self-awareness|depressive symptom trajectories|hematology analyzer|nhanes|hrs,\s*elsa|share and tilda|english longitudinal study of ageing|canadian longitudinal study on aging|sg70|digital cognitive screening|sequential digital cognitive|hearing intervention|renal dialysis|loop diuretics|ototoxicity|aortic valve replacement|lung transplant|are glp-1 drugs safe|annual dementia incidence|illicit injectable peptides|cystic fibrosis|dravet syndrome|obsessive-compulsive|acute neurotrauma|tinnitus|drug-induced liver injury|hiv status|antiretroviral|clostridioides difficile|prostate cancer diagnosis|pulmonary nodules|nnu-net|white matter hyperintensity segmentation|mri foundation model|risk nomogram|urinary proteomics|carboxymethyllysine|benchmarking.*large language models|sugar exposure|cue-potentiated motivation|dietary fiber|gestational protein restriction|oocyte-specific|follicles take the slow lane|maternal|gestational|preterm|placental|childhood|pediatric|paediatric|adolescents?|experimental social geroscience|delirium and long-term cognitive|comparing plasma p-tau217|absolute risk of progression|plasma neurodegeneration biomarkers|evaluation of semaphorin|circulating gelsolin|disease-specific versus symptom-specific neuroimaging|personal hba1c trajectories|photoacoustic tomography|dopaminergic differentiation.*cnt|multifunctional cnt|in chronic infection)\b/i;
const unrelatedCancerTitle = /\b(?:lung cancer|colorectal cancer|pancreatic cancer|glioblastoma|prostate cancer|breast cancer|melanoma|leukemia|lymphoma|head and neck cancer|urothelial|ovarian cancer|gastric cancer)\b/i;

/* ---- ClinicalTrials.gov age-related & geroscience trial selectivity ---- */
const trialAgingCondition = /\b(?:alzheimer|parkinson|mild cognitive impairment|lewy body|frontotemporal dementia|dementia|amyotrophic lateral sclerosis|heart failure|atherosclero|coronary artery|coronary heart|chronic kidney|renal insufficiency, chronic|diabetic kidney|steatohepatitis|\bmash\b|\bnash\b|idiopathic pulmonary fibrosis|pulmonary fibrosis|macular degeneration|geographic atrophy|osteoarthritis|osteoporosis|sarcopenia|frailty|clonal hematopoiesis|immunosenescence|inflammaging|biological age|cellular senescence|aging|ageing|obesity|overweight|type 2 diabetes|diabetes mellitus, type 2)\b/i;
const trialCoreOrganOrGeroCondition = /\b(?:alzheimer|parkinson|mild cognitive impairment|lewy body|frontotemporal dementia|dementia|amyotrophic lateral sclerosis|heart failure|atherosclero|coronary artery|coronary heart|chronic kidney|renal insufficiency, chronic|diabetic kidney|steatohepatitis|\bmash\b|\bnash\b|idiopathic pulmonary fibrosis|pulmonary fibrosis|macular degeneration|geographic atrophy|osteoarthritis|osteoporosis|sarcopenia|frailty|clonal hematopoiesis|immunosenescence|inflammaging|biological age|cellular senescence|aging|ageing)\b/i;
const trialGeroscienceSignal = /\b(?:biological age|epigenetic (?:clock|age)|cellular senescence|senolyt\w*|senomorph\w*|inflammaging|immunosenescen\w*|clonal hematopoiesis|tet2|geroscien\w*|geroprotect\w*|partial reprogramming|thymic (?:regeneration|rejuvenation)|healthspan|nlrp3|il-1\s*(?:β|beta|blockade|inhibit\w*)|interleukin-1|il-6 (?:inhibit\w*|blockade|ligand|receptor)|ziltivekimab|pacibekitug|canakinumab|goflikicept|rapamycin|sirolimus|everolimus|myostatin|activin|apelin|klotho|fgf21|efimosfermin|fisetin|dasatinib|urolithin|trem2|lrrk2|gba1|alpha-synuclein|tau|amyloid|lp\(a\)|lipoprotein\(a\))\b/i;
const trialNovelModality = /\b(?:gene therapy|cell therapy|stem cell|ipsc|autologous|allogeneic|aav\b|crispr|base edit|prime edit|epigenome edit|mrna|sirna|antisense|aso\b|antibody|monoclonal|bispecific|degrader|protac|car-t|cell-based|dopaminergic|sasineprocel|bemdaneprocel)\b/i;
const trialNoiseExclude = /\b(?:healthy (?:people|adults?|participants?|volunteers?|subjects?)|who are otherwise healthy|formulation[s]? of|injection devices?|pre-filled syringe|pen-like|autoinjector|bioequivalen\w*|biosimilar|bridging study|mass balance|\[14c\]|radiolabel\w*|food effect|drug-drug interaction|drug interaction|relative bioavailability|birth control|contraceptive|emptying of the stomach|thorough qt|qtc|workflow|injection-timing|usual care|one combined pill|polypill|switching from|insulin-na[iï]ve|once-daily insulin|insulin glargine|insulin degludec|catheter removal|urinary retention|benign prostatic hyperplasia|psychosis|hallucinations|schizophrenia|major depressive|sleep apnea|constipation|appendicitis|sepsis|septic shock|asthma|cataract|phacoemulsification|periodontal|gingival|palatal stent|osteosarcoma|breast cancer|colorectal cancer|gastric cancer|medulloblastoma|solid tumor|duchenne|myasthenia gravis|palindromic rheumatism|long covid|post-acute covid|people living with hiv|dtn-based|dtg-based|acupuncture|moxibustion|herbal|traditional chinese medicine|chinese medicine|rhubarb|ganoderma|ergothioneine|ketone (?:ester|monoester)|prebiotic|probiotic|fermented foods|cold acclimation|contrast therapy|water-temperature|yoga|tai chi|qigong|mindfulness|meditation|physiotherapy|physical therapy|rehabilitation|structured exercise|concentric exercise|nutritional intervention|dietary|telehealth|mobile app|smartphone|caregiver|psychosocial|loneliness|psilocybin|magnesium citrate|methylene blue|loratadine|tadalafil|anesthesia|intubation|endoscopy|colonoscopy)\b/i;
const trialDisallowedPrimaryCond = /\b(?:healthy|cancer|carcinoma|tumor|tumour|neoplasm|sarcoma|leukemia|lymphoma|myeloma|melanoma|hiv|sepsis|asthma|cataract|urinary retention|prostatic hyperplasia|sleep apnea|schizophrenia|depression|constipation|appendicitis|covid|duchenne|myasthenia|rheumatism|periodontitis|loneliness|hypertrophic cardiomyopathy)\b/i;
const trialActiveStatuses = new Set(["NOT_YET_RECRUITING", "RECRUITING", "ENROLLING_BY_INVITATION", "ACTIVE_NOT_RECRUITING"]);
const trialTherapeuticTypes = new Set(["DRUG", "BIOLOGICAL", "GENETIC", "COMBINATION_PRODUCT"]);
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

function primaryInterventions(protocol) {
  const seen = new Set();
  const list = [];
  for (const iv of protocol.armsInterventionsModule?.interventions ?? []) {
    const raw = plain(iv.name ?? "")
      .replace(/^(?:drug|biological|genetic|combination product|dietary supplement)\s*:\s*/i, "")
      .replace(/\s+(?:dose\s*\d+|level\s*\d+|\d+)$/i, "")
      .trim();
    if (!raw || /\b(?:placebo|sham|no intervention|standard of care|usual care|control group|selected by)\b/i.test(raw)) continue;
    const key = raw.toLowerCase().replace(/\s*\d+\s*(?:mg|ug|mcg|g|ml)\b.*$/i, "").replace(/\b(?:tablet|capsule|injection|oral)s?\b/gi, "").replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    list.push({ name: raw, type: iv.type ?? "" });
  }
  return list;
}

export function selectTrials(studies = []) {
  const byNct = new Map();
  for (const study of studies) {
    const protocol = study?.protocolSection ?? study;
    const nctId = protocol?.identificationModule?.nctId;
    if (nctId && !byNct.has(nctId)) byNct.set(nctId, protocol);
  }

  const kept = [];
  for (const protocol of byNct.values()) {
    const { nctId, briefTitle = "", officialTitle = "" } = protocol.identificationModule ?? {};
    const status = protocol.statusModule ?? {};
    if (!trialActiveStatuses.has(status.overallStatus)) continue;

    const ages = protocol.eligibilityModule?.stdAges ?? [];
    if (!ages.some(age => age === "ADULT" || age === "OLDER_ADULT")) continue;

    const conditions = protocol.conditionsModule?.conditions ?? [];
    const condText = conditions.join(" ");
    const primaryCond = conditions[0] ?? "";
    const summary = protocol.descriptionModule?.briefSummary ?? "";
    const interventions = protocol.armsInterventionsModule?.interventions ?? [];
    const ivText = interventions.map(iv => `${iv.type ?? ""} ${iv.name ?? ""}`).join(" ");
    const fullText = [briefTitle, officialTitle, condText, ivText, summary].join(" ");
    const titleAndCond = [briefTitle, condText].join(" ");

    if (pediatric.test(titleAndCond)) continue;
    if (trialDisallowedPrimaryCond.test(primaryCond) && !trialGeroscienceSignal.test(briefTitle)) continue;
    if (trialNoiseExclude.test([briefTitle, officialTitle, ivText].join(" "))) continue;

    const hasTherapeuticModality = interventions.some(iv => trialTherapeuticTypes.has(iv.type));
    const design = protocol.designModule ?? {};
    const designInfo = design.designInfo ?? {};
    const purpose = designInfo.primaryPurpose ?? "";
    const isRandomized = designInfo.allocation === "RANDOMIZED";
    const control = protocol.armsInterventionsModule?.armGroups?.find(arm =>
      ["ACTIVE_COMPARATOR", "PLACEBO_COMPARATOR", "SHAM_COMPARATOR", "NO_INTERVENTION"].includes(arm.type));
    const isControlled = isRandomized || Boolean(control);
    const phases = (design.phases ?? []).filter(p => p !== "NA");
    const isPhase3 = phases.includes("PHASE3");
    const isPhase2 = phases.includes("PHASE2");
    const isPhase1 = phases.includes("PHASE1") || phases.includes("EARLY_PHASE1");
    const isPhase4 = phases.includes("PHASE4") && !isPhase3 && !isPhase2;
    if (isPhase4) continue;

    const isDirectGero = trialGeroscienceSignal.test(fullText);
    const primaryOutcomeText = (protocol.outcomesModule?.primaryOutcomes ?? []).map(o => o.measure ?? "").join(" ");
    const isAgingEndpoint = /\b(?:biological age|epigenetic (?:clock|age)|senescen\w*|inflammaging|immunosenescen\w*|clonal hematopoiesis|frailty|sarcopenia|healthspan)\b/i.test(
      [briefTitle, primaryOutcomeText].join(" ")
    );
    const isCoreOrganCond = trialCoreOrganOrGeroCondition.test(titleAndCond);
    const isAgeCond = trialAgingCondition.test(titleAndCond) || isAgingEndpoint;
    if (!isAgeCond) continue;

    if (!hasTherapeuticModality) {
      const isGeroSupplement = isDirectGero && isAgingEndpoint && isRandomized && Boolean(control) &&
        interventions.some(iv => iv.type === "DIETARY_SUPPLEMENT");
      if (!isGeroSupplement) continue;
    }

    if (purpose && !["TREATMENT", "PREVENTION"].includes(purpose)) {
      if (!(purpose === "BASIC_SCIENCE" && isDirectGero && isAgingEndpoint && hasTherapeuticModality)) continue;
    }

    if (!phases.length && !(isDirectGero && isAgingEndpoint && isRandomized)) continue;

    const enrollment = Number(design.enrollmentInfo?.count ?? 0);
    const sponsorClass = protocol.sponsorCollaboratorsModule?.leadSponsor?.class ?? "";
    const sponsorName = protocol.sponsorCollaboratorsModule?.leadSponsor?.name ?? "";
    const isNovel = trialNovelModality.test(fullText);

    // Require design rigor: Phase 2/3 must be randomized or controlled; reject tiny uncontrolled trials unless high-novelty Phase 1/2.
    if ((isPhase2 || isPhase3) && !isControlled) continue;
    if (enrollment > 0 && enrollment < 25 && !(isPhase1 && (isNovel || isDirectGero))) continue;

    // Obesity and T2D generate heavy me-too glycemic/weight-loss volume; require organ outcome, differentiated mechanism, or cardiovascular/morbidity Phase 3.
    const pureMetabolicOnly = !isCoreOrganCond && /\b(?:obesity|overweight|type 2 diabetes|diabetes mellitus, type 2|chronic weight management)\b/i.test(titleAndCond);
    if (pureMetabolicOnly) {
      const differentiated = isDirectGero || /\b(?:myostatin|activin|lean mass|muscle mass|sarcopen|amylin|triple agonist|cardiovascular (?:death|outcome|event)|mace\b)\b/i.test(fullText);
      const outcomePhase3 = isPhase3 && isControlled && enrollment >= 500 && sponsorClass === "INDUSTRY" &&
        /\b(?:cardiovascular|mortality|mace|hospitalization|heart failure|kidney|renal|liver|fibrosis|lean mass)\b/i.test(primaryOutcomeText + " " + briefTitle);
      if (!differentiated && !outcomePhase3) continue;
    }

    // Phase 1 trials must either target a novel/geroscience mechanism or test a biological/genetic therapy in a core age-related disease.
    if (isPhase1 && !isPhase2 && !isPhase3) {
      const hasBiologicOrGenetic = interventions.some(iv => iv.type === "BIOLOGICAL" || iv.type === "GENETIC");
      if (!(isDirectGero || isNovel || (hasBiologicOrGenetic && isCoreOrganCond && enrollment >= 20))) continue;
    }

    // Score trials by scientific & translational value for aging biology.
    let priority = 0;
    if (isDirectGero) priority += 6;
    if (isAgingEndpoint) priority += 4;
    if (isCoreOrganCond) priority += 3;
    if (isNovel) priority += 3;
    if (isPhase3) priority += 4;
    else if (isPhase2) priority += 3;
    else if (isPhase1) priority += 1;
    if (isControlled) priority += 2;
    if (enrollment >= 200) priority += 2;
    else if (enrollment >= 80) priority += 1;
    if (sponsorClass === "INDUSTRY" || sponsorClass === "NIH") priority += 1;

    const phaseLabel = phases.map(p => p.replace("EARLY_PHASE", "Early Phase ").replace("PHASE", "Phase ")).join("/");
    const endpoint = protocol.outcomesModule?.primaryOutcomes?.[0];
    const activeIvs = primaryInterventions(protocol);
    const leadIv = activeIvs[0];
    const ivDisplay = activeIvs.slice(0, 2).map(iv => {
      const kind = iv.type ? iv.type.toLowerCase().replaceAll("_", " ") : "";
      return kind && kind !== "drug" ? `${iv.name} (${kind})` : iv.name;
    }).join(" + ");
    const trialKey = sponsorName && leadIv
      ? ["trial", sponsorName.toLowerCase().replace(/[^a-z0-9]+/g, ""), leadIv.name.toLowerCase().replace(/[^a-z0-9]+/g, "")].join("|")
      : undefined;

    kept.push({
      title: plain(briefTitle),
      url: "https://clinicaltrials.gov/study/" + nctId,
      source: "ClinicalTrials.gov",
      date: status.studyFirstPostDateStruct?.date,
      priority,
      enrollment,
      trialKey,
      meta: [
        nctId,
        phaseLabel,
        isRandomized ? "randomized" : "",
        status.overallStatus?.replaceAll("_", " ").toLowerCase(),
        enrollment ? (design.enrollmentInfo.type === "ACTUAL" ? "Enrolled " : "Target N=") + enrollment : ""
      ].filter(Boolean).join(" · "),
      detail: [
        ivDisplay && ("Intervention: " + shorten(ivDisplay, 90)),
        sponsorName,
        endpoint && ("Primary endpoint: " + shorten(endpoint.measure, 120) +
          (endpoint.timeFrame ? " (" + shorten(endpoint.timeFrame, 64) + ")" : "")),
        control && ("Comparator: " + shorten(plain(control.label).replace(/^(?:arm|part|group)\s*[a-z0-9]+\s*:\s*/i, ""), 60))
      ].filter(Boolean).map(text => text.replace(/[.\s]+$/, "")).join(". ")
    });
  }

  return kept.sort((a, b) => b.priority - a.priority || (b.date ?? "").localeCompare(a.date ?? "") || b.enrollment - a.enrollment);
}

async function newTrials(date) {
  const fields = "NCTId,BriefTitle,OfficialTitle,BriefSummary,Condition,Phase,StudyFirstPostDate,OverallStatus,EnrollmentCount,EnrollmentType,LeadSponsorName,LeadSponsorClass,PrimaryOutcomeMeasure,PrimaryOutcomeTimeFrame,ArmGroupLabel,ArmGroupType,StdAge,InterventionType,InterventionName,DesignAllocation,DesignMasking,DesignPrimaryPurpose";
  const statusFilter = "NOT_YET_RECRUITING|RECRUITING|ENROLLING_BY_INVITATION";
  const conditions = [
    "Alzheimer Disease", "Parkinson Disease", "Mild Cognitive Impairment", "Frontotemporal Dementia",
    "Lewy Body Disease", "Amyotrophic Lateral Sclerosis", "Heart Failure", "Atherosclerosis",
    "Coronary Artery Disease", "Clonal Hematopoiesis", "Chronic Kidney Disease",
    "Metabolic Dysfunction Associated Steatohepatitis", "Idiopathic Pulmonary Fibrosis",
    "Macular Degeneration", "Osteoarthritis", "Osteoporosis", "Sarcopenia", "Frailty",
    "Obesity", "Type 2 Diabetes"
  ].map(condition => '"' + condition + '"').join(" OR ");

  const diseaseParams = new URLSearchParams({
    "query.cond": conditions,
    "filter.overallStatus": statusFilter,
    "query.term": `AREA[StudyFirstPostDate]RANGE[${shift(date, -5)},${date}] AND AREA[StudyType]INTERVENTIONAL AND (AREA[Phase]PHASE1 OR AREA[Phase]PHASE2 OR AREA[Phase]PHASE3) AND (AREA[InterventionType]DRUG OR AREA[InterventionType]BIOLOGICAL OR AREA[InterventionType]GENETIC OR AREA[InterventionType]COMBINATION_PRODUCT)`,
    "pageSize": "70",
    "sort": "StudyFirstPostDate:desc",
    "fields": fields
  });
  const geroParams = new URLSearchParams({
    "filter.overallStatus": statusFilter,
    "query.term": `AREA[StudyFirstPostDate]RANGE[${shift(date, -10)},${date}] AND AREA[StudyType]INTERVENTIONAL AND ("biological age" OR "epigenetic clock" OR "epigenetic age" OR "cellular senescence" OR senolytic OR senomorphic OR inflammaging OR immunosenescence OR "clonal hematopoiesis" OR geroscience OR geroprotector OR "partial reprogramming" OR "thymic regeneration" OR healthspan OR ziltivekimab OR pacibekitug)`,
    "pageSize": "40",
    "sort": "StudyFirstPostDate:desc",
    "fields": fields
  });

  const results = await Promise.allSettled([
    get("https://clinicaltrials.gov/api/v2/studies?" + diseaseParams),
    get("https://clinicaltrials.gov/api/v2/studies?" + geroParams)
  ]);
  const fulfilled = results.filter(r => r.status === "fulfilled");
  if (!fulfilled.length) throw results[0].reason;
  const studies = fulfilled.flatMap(r => r.value?.studies ?? []);
  return selectTrials(studies);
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
  const doi = (url.match(/(?:doi\.org\/|(?:bio|med)rxiv\.org\/content\/)([^?#]+)/i)?.[1] ?? "")
    .replace(/v\d+$/i, "").toLowerCase();
  const natureSlug = url.match(/nature\.com\/articles\/(s\d{5}-\d{2,4}-[a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? "";
  return [
    url.toLowerCase(),
    plain(row.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(),
    ...(doi ? [doi] : []),
    ...(natureSlug ? ["10.1038/" + natureSlug] : []),
    ...(row.cluster ? [row.cluster] : []),
    ...(row.entity ? [row.entity] : []),
    ...(row.trialKey ? [row.trialKey] : []),
    ...(row.industry ? financingKeys(row.title) : [])
  ].filter(Boolean).map(key => createHash("sha256").update(key).digest("hex"));
}

function cleanPaperDetail(value) {
  return plain(value).replace(/^(?:abstract|background|summary|motivation)\s*:?\s+/i, "");
}

function isRecentAcademic(item, date, lookbackDays = 7, maxPublishedDays = 18) {
  const pub = dateLabel(item);
  const seen = item.firstSeenAt ?? "";
  const oldestWindow = shift(date, -lookbackDays);
  const oldestPub = shift(date, -maxPublishedDays);
  if (pub && pub >= oldestWindow && pub <= date) return true;
  if (seen && seen >= oldestWindow && seen <= date) {
    return !pub || (pub >= oldestPub && pub <= date);
  }
  return false;
}

function isCleanAcademicPaper(item) {
  if (!["journal", "preprint"].includes(item.sourceKind)) return false;
  if (item.articleClass === "notice" || item.articleClass === "news-comment") return false;
  const title = plain(item.title);
  const url = safeUrl(item.canonicalUrl || item.url);
  if (!title || !url) return false;
  if (springerMagazineDoi.test(url)) return false;
  if (newsroomJournalSource.test(item.sourceName ?? "")) return false;
  if (nonResearchTitle.test(title)) return false;

  const digestText = plain((item.digest ?? []).join(" "));
  if (nonResearchDigest.test(digestText)) return false;
  if (item.sourceKind === "journal") {
    if (!digestText || digestText.length < 40 || digestText.toLowerCase() === title.toLowerCase()) return false;
  }
  return true;
}

function isReviewLike(item) {
  const title = plain(item.title);
  const digestText = plain((item.digest ?? []).join(" "));
  return reviewClass.test(item.articleClass ?? "") ||
    /\b(?:a perspective|in this perspective|this review|review evaluates|advances and challenges|go to trial)\b/i.test(title + " " + digestText);
}

function scoreGenomicsPaper(item) {
  const title = plain(item.title);
  const digestText = plain((item.digest ?? []).join(" "));
  const full = title + " " + digestText;
  const isJournal = item.sourceKind === "journal";
  const isFlagship = methodsFlagshipJournals.has(item.sourceName);

  if (clinicalTrialPaper.test(full)) return null;
  if (genomicsNoiseExclude.test(full)) return null;
  if (nonMammalianAgri.test(full) && !(isFlagship && wetLabMethodSignal.test(full))) return null;

  const titleEpi = epigeneticsCore.test(title);
  const titleFunc = funcGenomicsCore.test(title);
  const titleSc = singleCellSpatialCore.test(title);
  const anyEpi = titleEpi || epigeneticsCore.test(digestText);
  const anyFunc = titleFunc || funcGenomicsCore.test(digestText);
  const anySc = titleSc || singleCellSpatialCore.test(digestText);
  const hasWetMethod = wetLabMethodSignal.test(full);
  const hasCompMethod = compMethodSignal.test(full);
  const hasMethod = hasWetMethod || hasCompMethod;
  const createsMethod = methodCreationDigest.test(full);

  if (isJournal) {
    const qualifies =
      titleEpi ||
      titleFunc ||
      (titleSc && (hasMethod || anyEpi || anyFunc || ["Nature Methods", "Nature Genetics", "Nature Biotechnology"].includes(item.sourceName))) ||
      (isFlagship && hasMethod && createsMethod && (anyEpi || anyFunc || anySc));
    if (!qualifies) return null;
  } else {
    // Stricter preprint gate: require explicit method/benchmark OR core epigenetics/functional-genomics title.
    if (item.sourceName === "medRxiv" && !titleFunc && !titleEpi) return null;
    const strongTitle = titleEpi || titleFunc || (titleSc && hasMethod);
    const highValuePreprint = hasMethod || genomicsBullseye.test(title);
    if (!strongTitle || !highValuePreprint) return null;
  }

  let pts = 0;
  if (isFlagship) pts += 7;
  else if (isJournal) pts += 4;
  if (genomicsBullseye.test(title)) pts += 6;
  else if (genomicsBullseye.test(digestText)) pts += 3;
  if (hasWetMethod) pts += 4;
  else if (hasCompMethod) pts += 3;
  if (titleEpi) pts += 2;
  if (titleFunc) pts += 2;
  if (immuneAgingCore.test(full) || coreAgingBiology.test(full) || /\b(?:t cell|hematopoie|microglia|coronary|alzheimer|neurodegenerat)\b/i.test(full)) pts += 2;
  if (isReviewLike(item)) pts -= 4;
  if (item.isNew) pts += 1;

  if (pts < 7) return null;
  const tag = hasWetMethod ? "Methods" : hasCompMethod ? "Computational" : titleFunc ? "Functional genomics" : "Epigenetics";
  return { score: pts, tag, isPrimaryMethod: hasWetMethod || hasCompMethod || titleFunc || titleEpi };
}

function scoreAgingPaper(item) {
  const title = plain(item.title);
  const digestText = plain((item.digest ?? []).join(" "));
  const full = title + " " + digestText;
  const isJournal = item.sourceKind === "journal";
  const isFlagship = agingFlagshipJournals.has(item.sourceName);

  if (clinicalTrialPaper.test(full)) return null;
  if (agingNoiseExclude.test(full)) return null;
  if (nonMammalianAgri.test(full)) return null;

  const hasImmuneAging = immuneAgingCore.test(full);
  const hasImmuneTitle = immuneAgingCore.test(title);
  const hasCoreAgingTitle = coreAgingBiology.test(title);
  const hasCoreAging = hasCoreAgingTitle || coreAgingBiology.test(digestText);
  const hasDiseaseTitle = ageRelatedDiseaseCore.test(title);
  const hasMech = mechanisticAgingSignal.test(full);
  const hasEpiClock = epigeneticClockAging.test(full);
  const hasHallmark = hallmarkAgingSignal.test(full);

  // Exclude unrelated oncology papers unless explicitly framed around aging, senescence, or clonal hematopoiesis.
  if (unrelatedCancerTitle.test(title) && !/\b(?:aging|ageing|clonal hematopoiesis|tet2|dnmt3a|senescen\w*|immunosenescen\w*|oncogenic surveillance)\b/i.test(title)) {
    return null;
  }

  if (isJournal) {
    if (!isFlagship && !hasImmuneAging && !hasCoreAgingTitle) return null;
    const qualifies =
      hasImmuneTitle ||
      (hasImmuneAging && (hasCoreAging || hasDiseaseTitle)) ||
      (hasCoreAgingTitle && hasMech) ||
      (item.sourceName === "Nature Aging" && hasMech) ||
      (hasDiseaseTitle && hasMech);
    if (!qualifies) return null;
  } else {
    // Stricter preprint gate: require explicit mechanistic aging biology, immune aging, senescence, clocks, or causal disease genetics.
    if (!hasMech) return null;
    const qualifiesPreprint =
      hasImmuneTitle ||
      (hasCoreAgingTitle && (hasHallmark || hasEpiClock || hasImmuneAging || /\b(?:proteom|single-?cell|chromatin|transcriptom|transposable|geroprotect)\b/i.test(full))) ||
      (hasDiseaseTitle && (hasImmuneAging || hasEpiClock || /\b(?:senescen\w*|mendelian randomi[sz]ation|allelic regulatory|geroprotect|single-?cell|single-?nucleus|spatial|clonal hematopoiesis)\b/i.test(full)));
    if (!qualifiesPreprint) return null;
  }

  let pts = 0;
  if (topAgingPriorityJournals.has(item.sourceName)) pts += 8;
  else if (isFlagship) pts += 7;
  else if (isJournal) pts += 3;

  if (hasImmuneTitle) pts += 7;
  else if (hasImmuneAging) pts += 5;
  if (hasEpiClock) pts += 5;
  if (hasHallmark) pts += 4;
  if (hasCoreAgingTitle) pts += 2;
  if (hasDiseaseTitle) pts += 2;
  if (/\b(?:single-?cell|single-?nucleus|multi-?omic|proteom|transcriptom|chromatin|epigenet|crispr|qtl|mendelian randomi[sz]ation|causal)\b/i.test(full)) pts += 2;
  if (isReviewLike(item)) pts -= 4;
  if (item.isNew) pts += 1;

  if (pts < 8) return null;
  const tag = hasImmuneAging ? "Immune aging" :
    hasEpiClock ? "Epigenetic & omic aging" :
    /\bsenesce|senolyt|senomorph/i.test(full) ? "Senescence" :
    /\b(?:alzheimer|parkinson|dementia|neurodegenerat|tau|amyloid|brain aging|myelin|microglia|als\b|huntington)\b/i.test(full) ? "Brain aging & neurodegeneration" :
    /\b(?:atherosclero|heart failure|cardiac|vascular|endotheli|cardiometabolic|kidney|mash|masld|adipose|metabolic)\b/i.test(full) ? "Cardiometabolic aging" :
    "Aging biology";
  return { score: pts, tag };
}

function formatPaperEntry(item, tag) {
  const evidence = item.sourceKind === "preprint" ? "Preprint" :
    isReviewLike(item) ? "Review or perspective" : "Journal publication";
  const finding = item.digest?.find(line =>
    /we (?:show|find|report|observed|found|identify|introduce|reveal|demonstrate|uncover|present|develop)|(?:study|authors|results|data|work) (?:show|reveal|indicate|demonstrate|present|introduce|identif)/i.test(line));
  const fallbackLines = (item.digest ?? []).filter(line => !newsletter.test(line)).slice(0, 2).join(" ");
  const detail = cleanPaperDetail(finding && plain(finding).length >= 90 ? finding : fallbackLines);
  return entry(item, detail, [
    evidence,
    tag,
    item.keyFacts?.evidenceLevel === "preclinical" ? "Preclinical" : ""
  ].filter(Boolean).join(" · "));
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

  // Merge biotech + radar copies of the same URL FIRST so full digest/metadata from both are checked together.
  const academicByUrl = new Map();
  for (const item of [...articles, ...radarItems]) {
    if (!["journal", "preprint"].includes(item.sourceKind)) continue;
    const key = safeUrl(item.canonicalUrl || item.url).toLowerCase();
    if (!key) continue;
    const existing = academicByUrl.get(key);
    if (!existing) {
      academicByUrl.set(key, { ...item, digest: [...(item.digest ?? [])] });
    } else {
      const mergedDigest = [...existing.digest];
      for (const line of item.digest ?? []) {
        if (!mergedDigest.includes(line)) mergedDigest.push(line);
      }
      academicByUrl.set(key, {
        ...item,
        ...existing,
        articleClass: existing.articleClass && existing.articleClass !== "unknown" ? existing.articleClass : item.articleClass,
        isNew: Boolean(existing.isNew || item.isNew),
        firstSeenAt: existing.firstSeenAt && item.firstSeenAt
          ? (existing.firstSeenAt < item.firstSeenAt ? existing.firstSeenAt : item.firstSeenAt)
          : (existing.firstSeenAt || item.firstSeenAt),
        digest: mergedDigest
      });
    }
  }
  const academicPool = [...academicByUrl.values()].filter(item =>
    isRecentAcademic(item, date, 7, 18) && isCleanAcademicPaper(item)
  );

  // Drop companion Nature Research Briefings ("We show that X, the Y that...") when the primary article from the same journal is present.
  const briefingStop = new Set(["the", "and", "for", "with", "that", "from", "into", "this", "have", "during", "human", "mouse", "aging", "ageing", "brain", "cells", "cell", "study", "shows", "show"]);
  const contentTokens = text => new Set(plain(text).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length >= 4 && !briefingStop.has(w)));
  const dedupedAcademic = academicPool.filter(item => {
    const d0 = plain(item.digest?.[0] ?? "");
    if (!/^we show that\b/i.test(d0)) return true;
    const toks = contentTokens(item.title + " " + d0);
    return !academicPool.some(other => {
      if (other === item || other.sourceName !== item.sourceName) return false;
      if (/^we show that\b/i.test(plain(other.digest?.[0] ?? ""))) return false;
      const otherToks = contentTokens(other.title + " " + (other.digest ?? []).join(" "));
      let shared = 0;
      for (const t of toks) if (otherToks.has(t)) shared++;
      return shared >= 4;
    });
  });

  const genomicsCandidates = [];
  const agingCandidates = [];
  for (const item of dedupedAcademic) {
    const g = scoreGenomicsPaper(item);
    const a = scoreAgingPaper(item);
    if (g && a) {
      // Route overlap papers to whichever section is the stronger fit (methods/assays/QTL/CRISPR stay in genomics).
      const preferGenomics = g.tag === "Methods" || g.tag === "Computational" || g.tag === "Functional genomics" || g.score > a.score;
      if (preferGenomics) genomicsCandidates.push({ item, ...g });
      else agingCandidates.push({ item, ...a });
    } else if (g) {
      genomicsCandidates.push({ item, ...g });
    } else if (a) {
      agingCandidates.push({ item, ...a });
    }
  }
  const sortAcademic = (x, y) => y.score - x.score ||
    dateLabel(y.item).localeCompare(dateLabel(x.item)) || (y.item.score ?? 0) - (x.item.score ?? 0);
  const genomicsPapers = genomicsCandidates.sort(sortAcademic).map(({ item, tag }) => formatPaperEntry(item, tag));
  const agingPapers = agingCandidates.sort(sortAcademic).map(({ item, tag }) => formatPaperEntry(item, tag));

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
    block("Aging biology and age-related diseases", agingPapers, 4),
    block("Epigenetics, functional genomics and single-cell methods", genomicsPapers, 4),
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

const easternClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export function easternParts(now = new Date()) {
  const parts = Object.fromEntries(easternClock.formatToParts(now).map(part => [part.type, Number(part.value)]));
  return { hour: parts.hour ?? 0, minute: parts.minute ?? 0, second: parts.second ?? 0 };
}

export function computeWaitUntil(now, target = "08:00", maxWaitMinutes = 55) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(target ?? ""));
  if (!match) throw new Error("Expected --wait-until HH:MM (24-hour Eastern Time)");
  const targetSeconds = Number(match[1]) * 3600 + Number(match[2]) * 60;
  const { hour, minute, second } = easternParts(now);
  const nowSeconds = hour * 3600 + minute * 60 + second;
  const diffSeconds = targetSeconds - nowSeconds;
  if (diffSeconds <= 0) return { status: "ready", waitMs: 0 };
  if (diffSeconds > maxWaitMinutes * 60) return { status: "too-early", waitMs: diffSeconds * 1000 };
  return { status: "wait", waitMs: diffSeconds * 1000 };
}

async function main() {
  const { values } = parseArgs({ options: {
    date: { type: "string" }, send: { type: "boolean" },
    "wait-until": { type: "string" },
    output: { type: "string", default: ".preview" },
    "biotech-root": { type: "string", default: "data/digests" },
    "radar-root": { type: "string" }
  } });
  const now = new Date();
  const today = eastern.format(now);
  const { hour } = easternParts(now);
  const date = values.date ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || shift(date, 0) !== date) throw new Error("Expected YYYY-MM-DD");
  if (values.send && today !== date) throw new Error("Live delivery is limited to today's edition in Eastern Time.");

  const state = "data/state/combined-mail";
  const receipt = join(state, date + ".json");
  if (values.send && existsSync(receipt)) {
    console.log("Combined digest already sent for " + date);
    return;
  }

  if (values.send && values["wait-until"]) {
    const plan = computeWaitUntil(now, values["wait-until"]);
    if (plan.status === "too-early") {
      console.log(`Skipping automatic trigger well before ${values["wait-until"]} Eastern (${Math.round(plan.waitMs / 60000)} min early).`);
      return;
    }
    if (plan.status === "wait") {
      console.log(`Waiting ${Math.ceil(plan.waitMs / 1000)}s until ${values["wait-until"]} Eastern before sending...`);
      while (true) {
        const remaining = computeWaitUntil(new Date(), values["wait-until"]);
        if (remaining.status !== "wait" || remaining.waitMs <= 0) break;
        await new Promise(resolve => setTimeout(resolve, Math.min(remaining.waitMs, 30000)));
      }
    }
  } else if (values.send && process.env.DIGEST_AUTOMATIC === "1" && hour < 8) {
    console.log("Skipping a delayed scheduled trigger before 8 a.m. Eastern.");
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
