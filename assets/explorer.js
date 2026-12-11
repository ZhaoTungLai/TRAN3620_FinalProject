(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const PAGE_SIZE = 25;
  let CATEGORY_ORDER = [
    "medical_treatment",
    "critical_care",
    "combat_casualty",
    "infectious_disease",
    "psych_rehab",
    "environmental_injury",
    "cbrn_exposure",
  ];
  const FORM_ORDER = [
    "single_equivalent",
    "synonym_set",
    "eponym_retained",
    "hybrid_notation",
  ];
  const MORPHEMES = [
    {
      id: "property",
      glyph: "性",
      group: "modifier",
      roleEn: "Modifier",
      roleZh: "修飾成分",
      labelEn: "Property or type",
      labelZh: "性質或類型",
      noteEn: "Usually marks a property before the following head noun, as in 感染性 + 疾病.",
      noteZh: "通常置於中心名詞前標示性質，例如「感染性」＋疾病。",
      cueEn: "-ic, -ous, -al, -ive",
      cueZh: "-ic、-ous、-al、-ive",
      sourceTest: /(?:ic|ous|al|ive|ary|ant|ent|ity|ness)\b/i,
      ruleEn: "Requires 性 as a bound property or type marker inside a Chinese form.",
      ruleZh: "需要「性」在中文形式中作為性質或類型的構詞成分。",
      match: (entry) => targetTermForms(entry).some((form) => form.includes("性")),
    },
    {
      id: "eponym",
      glyph: "氏",
      group: "eponym",
      roleEn: "Name marker",
      roleZh: "人名標記",
      labelEn: "Eponym linking marker",
      labelZh: "人名連接標記",
      noteEn: "Places 氏 between a retained personal name and the Chinese medical head noun, as in Bell氏脫位.",
      noteZh: "在保留的外文人名與中文醫學中心詞之間加入「氏」，例如「Bell氏脫位」。",
      cueEn: "retained personal names, possessive eponyms",
      cueZh: "保留人名、所有格人名術語",
      sourceTest: /\b[A-Z][A-Za-zÀ-ÖØ-öø-ÿ'’-]+/,
      ruleEn: "Requires 氏 before a Chinese medical head, linking a retained person's name to the following concept.",
      ruleZh: "需要「氏」位於中文醫學中心詞之前，把人名與其後概念連接起來。",
      match: (entry) =>
        String(entry.target_text)
          .split(/[；;，,]/)
          .some((form) => /氏[\u3400-\u9fff]/.test(form)),
    },
    {
      id: "method",
      glyph: "法",
      group: "procedure",
      roleEn: "Method",
      roleZh: "方法",
      labelEn: "Method or technique",
      labelZh: "方法或技術",
      noteEn: "Names a procedure or technique, especially anesthesia, analgesia, and transfusion methods.",
      noteZh: "標示程序或技術，常見於麻醉、止痛及輸血方法。",
      cueEn: "method, anesthesia, analgesia",
      cueZh: "method、anesthesia、analgesia",
      sourceTest: /\b(?:anesthesia|analgesia|method|transfusion)\w*/i,
      ruleEn: "Requires a Chinese form to end in 法, marking a method or technique.",
      ruleZh: "需要中文形式以「法」結尾，標示方法或技術。",
      match: (entry) => targetTermForms(entry).some((form) => form.endsWith("法")),
    },
    {
      id: "disease",
      glyph: "病",
      group: "clinical",
      roleEn: "Condition",
      roleZh: "狀況",
      labelEn: "Disease or disorder",
      labelZh: "疾病或障礙",
      noteEn: "Acts as the clinical head noun, often for psychosis, sickness, or disease.",
      noteZh: "作為臨床中心名詞，常見於精神病、疾病或 sickness。",
      cueEn: "psychosis, disease, sickness",
      cueZh: "psychosis、disease、sickness",
      sourceTest: /\b(?:psychosis|disease|sickness)\w*/i,
      ruleEn: "Requires 病 as a disease head or in an established clinical construction such as 病性 or 病變; 病毒 and 病人 are not disease heads.",
      ruleZh: "需要「病」作疾病中心詞，或用於「病性」「病變」等臨床結構；「病毒」與「病人」不計入。",
      match: (entry) =>
        targetTermForms(entry).some(
          (form) =>
            form.endsWith("病") ||
            form.includes("病性") ||
            form.includes("病變")
        ),
    },
    {
      id: "malaria",
      glyph: "瘧",
      group: "clinical",
      roleEn: "Disease marker",
      roleZh: "疾病標記",
      labelEn: "Malaria term element",
      labelZh: "瘧疾詞素",
      noteEn: "Identifies a malaria form or malaria-related medical concept, including names such as 傷寒型瘧.",
      noteZh: "標示瘧疾類型或相關醫學概念，包括「傷寒型瘧」等名稱。",
      cueEn: "malaria, Plasmodium disease forms",
      cueZh: "malaria、瘧原蟲疾病類型",
      sourceTest: /\bmalaria\b/i,
      ruleEn: "Requires 瘧 inside a Chinese term and therefore counts malaria forms regardless of whether 瘧 appears at the beginning or end.",
      ruleZh: "需要中文術語中包含「瘧」，因此無論「瘧」位於詞首或詞尾，都會計入瘧疾類型。",
      match: (entry) =>
        targetTermForms(entry).some((form) => form.includes("瘧")),
    },
    {
      id: "inflammation",
      glyph: "炎",
      group: "clinical",
      roleEn: "Condition",
      roleZh: "狀況",
      labelEn: "Inflammation",
      labelZh: "炎症",
      noteEn: "Names an inflammatory condition and strongly tracks English terms ending in -itis.",
      noteZh: "標示炎症，通常對應以 -itis 結尾的英文術語。",
      cueEn: "-itis",
      cueZh: "-itis",
      sourceTest: /\b[a-z]+itis\b/i,
      ruleEn: "Requires 炎 as the inflammation head or in the modifier 炎性, not merely inside a pathogen name.",
      ruleZh: "需要「炎」作炎症中心詞，或用於修飾成分「炎性」，不包括僅出現在病原體名稱中的情況。",
      match: (entry) =>
        targetTermForms(entry).some(
          (form) => form.endsWith("炎") || form.includes("炎性")
        ),
    },
    {
      id: "state",
      glyph: "症",
      group: "clinical",
      roleEn: "Condition",
      roleZh: "狀況",
      labelEn: "Condition or pathological state",
      labelZh: "狀況或病理狀態",
      noteEn: "Builds condition names such as lymphocytosis, depression, and syndrome terms.",
      noteZh: "構成淋巴球增多症、憂鬱症及症候群等狀況名稱。",
      cueEn: "-osis, syndrome, condition",
      cueZh: "-osis、syndrome、condition",
      sourceTest: /\b(?:[a-z]+osis|syndrome|condition)\b/i,
      ruleEn: "Requires a condition use: a form ending in 症, or an explicit 症候群 or 症候性 construction.",
      ruleZh: "需要構成狀況名稱：以「症」結尾，或明確使用「症候群」「症候性」等結構。",
      match: (entry) =>
        targetTermForms(entry).some(
          (form) =>
            form.endsWith("症") ||
            form.includes("症候群") ||
            form.includes("症候性")
        ),
    },
    {
      id: "procedure",
      glyph: "術",
      group: "procedure",
      roleEn: "Procedure",
      roleZh: "程序",
      labelEn: "Operation or procedure",
      labelZh: "手術或程序",
      noteEn: "Names an operation or procedural intervention, such as resuscitation or amputation.",
      noteZh: "標示手術或程序性介入，例如復甦術或截斷術。",
      cueEn: "surgery, operation, resuscitation",
      cueZh: "surgery、operation、resuscitation",
      sourceTest: /\b(?:surgery|operation|resuscitation|amputation|procedure)\w*/i,
      ruleEn: "Requires the Chinese form to end in 術, so modifiers such as 手術後 do not count as procedure terms.",
      ruleZh: "需要中文形式以「術」結尾；「手術後」等修飾用法不計入程序術語。",
      match: (entry) => targetTermForms(entry).some((form) => form.endsWith("術")),
    },
    {
      id: "agent",
      glyph: "劑",
      group: "substance",
      roleEn: "Substance",
      roleZh: "物質",
      labelEn: "Agent or substance",
      labelZh: "作用劑或物質",
      noteEn: "Names a medicine, chemical, or other acting substance.",
      noteZh: "標示藥物、化學物質或其他作用劑。",
      cueEn: "agent, antidote, vesicant",
      cueZh: "agent、antidote、vesicant",
      sourceTest: /\b(?:agent|antidote|vesicant|analgesic)\w*/i,
      ruleEn: "Requires the Chinese form to end in 劑, so an agent named only as the cause of another condition is excluded.",
      ruleZh: "需要中文形式以「劑」結尾；僅作為其他狀況誘因的物質名稱不計入。",
      match: (entry) => targetTermForms(entry).some((form) => form.endsWith("劑")),
    },
    {
      id: "disorder",
      glyph: "障礙",
      group: "clinical",
      roleEn: "Condition",
      roleZh: "狀況",
      labelEn: "Disorder or impairment",
      labelZh: "障礙或功能受損",
      noteEn: "Names a disorder or impaired function, often translating English disorder.",
      noteZh: "標示障礙或功能受損，常對應英文 disorder。",
      cueEn: "disorder, impairment",
      cueZh: "disorder、impairment",
      sourceTest: /\b(?:disorder|impairment)\w*/i,
      ruleEn: "Requires 障礙 as the condition head or as the explicit modifier 障礙性.",
      ruleZh: "需要「障礙」作狀況中心詞，或作明確修飾成分「障礙性」。",
      match: (entry) =>
        targetTermForms(entry).some(
          (form) => form.endsWith("障礙") || form.includes("障礙性")
        ),
    },
    {
      id: "syndrome",
      glyph: "症候群",
      group: "clinical",
      roleEn: "Condition",
      roleZh: "狀況",
      labelEn: "Syndrome",
      labelZh: "症候群",
      noteEn: "Names a syndrome and closely tracks the English head noun syndrome.",
      noteZh: "標示症候群，通常對應英文中心名詞 syndrome。",
      cueEn: "syndrome",
      cueZh: "syndrome",
      sourceTest: /\bsyndrome\b/i,
      ruleEn: "Requires an explicit 症候群 construction; the character 症 alone is not enough.",
      ruleZh: "需要明確出現「症候群」結構；只有單字「症」不足以符合。",
      match: (entry) => targetTermForms(entry).some((form) => form.includes("症候群")),
    },
  ];
  const TERMS = {
    category: {
      combat_casualty: {
        en: "Casualty",
        zh: "戰傷與外傷",
        shortEn: "Casualty",
        shortZh: "戰傷",
      },
      critical_care: {
        en: "Critical Illness",
        zh: "危重症",
        shortEn: "Critical illness",
        shortZh: "危重症",
      },
      medical_treatment: {
        en: "Medical Treatment & Prevention",
        zh: "醫療處置與預防",
        shortEn: "Treatment",
        shortZh: "醫療處置",
      },
      cbrn_exposure: {
        en: "CBRN Exposure",
        zh: "化生放核暴露",
        shortEn: "CBRN",
        shortZh: "CBRN",
      },
      environmental_injury: {
        en: "Environmental & field injury",
        zh: "環境與野外傷害",
        shortEn: "Environment",
        shortZh: "野外傷害",
      },
      infectious_disease: {
        en: "Infectious Disease",
        zh: "傳染病",
        shortEn: "Infectious",
        shortZh: "傳染病",
      },
      psych_rehab: {
        en: "Psychological health",
        zh: "心理健康",
        shortEn: "Psychological",
        shortZh: "心理健康",
      },
    },
    form: {
      single_equivalent: {
        en: "Single Chinese equivalent",
        zh: "單一中文對應詞",
        shortEn: "Single",
        shortZh: "單一詞",
      },
      synonym_set: {
        en: "Multiple equivalents",
        zh: "多重對應詞",
        shortEn: "Multiple",
        shortZh: "多詞",
      },
      eponym_retained: {
        en: "Eponym retained",
        zh: "保留人名",
        shortEn: "Eponym",
        shortZh: "人名",
      },
      hybrid_notation: {
        en: "Mixed script or notation",
        zh: "混合文字或符號",
        shortEn: "Mixed",
        shortZh: "混合",
      },
    },
    checked: {
      yes: { en: "Human-checked", zh: "已人工核對" },
      no: { en: "Pending human check", zh: "待人工核對" },
    },
  };

  const FAMILIES = [
    {
      id: "injury",
      en: "physical trauma / wounds",
      zh: "外傷與傷口",
      search: "傷",
      test: (entry) =>
        !(
          /\b(?:post-traumatic stress disorder|post-traumatic syndrome|psychic trauma|traumatic delirium|traumatic hysteria|traumatic psychosis)\b/i.test(
            entry.source_text
          ) ||
          /創傷後精神|精神性創傷|外傷性譫妄|外傷性癔病|創傷性精神病/.test(
            entry.target_text
          )
        ) &&
        (/\b(?:wounds?|injured?|injur(?:y|ies)|trauma(?:tic)?|contusions?|lacerations?|abrasions?|gunshot|stab wound|blast injury|sprains?)\b/i.test(
          entry.source_text
        ) ||
          (entry.target_text.includes("傷") &&
            !entry.target_text.includes("傷寒"))),
    },
    {
      id: "shock",
      en: "shock",
      zh: "休克",
      search: "休克",
      test: (entry) => /\bshocks?\b/i.test(entry.source_text) || /休克/.test(entry.target_text),
    },
    {
      id: "bleeding",
      en: "hemorrhage / bleeding",
      zh: "出血",
      search: "出血",
      test: (entry) =>
        /\b(?:hemorrhages?|haemorrhages?|bleeding)\b/i.test(entry.source_text) ||
        /出血/.test(entry.target_text),
    },
    {
      id: "fracture",
      en: "fracture",
      zh: "骨折",
      search: "骨折",
      test: (entry) => /\bfractures?\b/i.test(entry.source_text) || /骨折/.test(entry.target_text),
    },
    {
      id: "burn",
      en: "burns",
      zh: "燒傷",
      search: "燒傷",
      test: (entry) =>
        /\bburns?\b/i.test(entry.source_text) || /燒傷|灼傷/.test(entry.target_text),
    },
    {
      id: "amputation",
      en: "amputation",
      zh: "截肢",
      search: "截肢",
      test: (entry) =>
        /\bamputat\w*\b/i.test(entry.source_text) || /截肢|截斷/.test(entry.target_text),
    },
    {
      id: "anesthesia",
      en: "anesthesia / analgesia",
      zh: "麻醉與止痛",
      search: "麻醉",
      test: (entry) =>
        /\b(?:anesthesia\w*|analgesi\w*|analgesic\w*)\b/i.test(
          entry.source_text
        ) || /麻醉|止痛|鎮痛|痛覺缺失/.test(entry.target_text),
    },
    {
      id: "infection",
      en: "infection / immunity",
      zh: "感染與免疫",
      search: "感染",
      test: (entry) =>
        /\b(?:infect\w*|immun\w*)\b/i.test(entry.source_text) ||
        /感染|傳染|免疫/.test(entry.target_text),
    },
    {
      id: "malaria",
      en: "malaria forms",
      zh: "瘧疾類型",
      search: "瘧",
      test: (entry) => /\bmalaria\b/i.test(entry.source_text) || /瘧/.test(entry.target_text),
    },
    {
      id: "named_infections",
      en: "named infectious diseases",
      zh: "具名傳染病",
      search: "傳染病",
      test: (entry) =>
        !(
          /\bmalaria\b/i.test(entry.source_text) ||
          /瘧/.test(entry.target_text) ||
          /\bimmune globulin\b/i.test(entry.source_text)
        ) &&
        (/\b(?:typhoid|cholera|dengue|dysentery|trench fever|epidemic typhus|vaccinia|epidemic (?:hepatitis|influenza|meningitis|encephalitis|parotitis|keratoconjunctivitis|typhus)|post-transfusion hepatitis|transfusion hepatitis|septic (?:arthritis|endocarditis|retinitis)|clostridium septicum|angina septica|dientamoeba diarrhea|tubercular diarrhea)\b/i.test(
          entry.source_text
        ) ||
          /傷寒|霍亂|登革|痢疾|戰壕熱|斑疹傷寒|牛痘|意外痘|種痘後脊髓炎|接種性水痘|膿毒性咽峽炎|敗血性心內膜炎|敗血性視網膜炎|敗血性關節炎|雙核阿米巴腹瀉|結核性腹瀉|肝炎|流感|腦膜炎|腦炎|腮腺炎|角結膜炎/.test(
            entry.target_text
          )),
    },
    {
      id: "poisoning",
      en: "poisoning / toxicity",
      zh: "中毒與毒性",
      search: "中毒",
      test: (entry) =>
        /\b(?:poison\w*|toxicity|toxic|antitoxic|venom\w*)\b/i.test(
          entry.source_text
        ) ||
        /中毒|毒物|毒素|毒性|解毒|毒血症|毒氣|毒气|毒蛇|毒魚|毒液/.test(
          entry.target_text
        ),
    },
    {
      id: "radiation",
      en: "radiation",
      zh: "放射",
      search: "放射",
      test: (entry) =>
        /\b(?:radiation|radioactive|radiological|x[- ]rays?)\b/i.test(
          entry.source_text
        ) ||
        /放射/.test(entry.target_text),
    },
    {
      id: "environment",
      en: "environmental exposure",
      zh: "環境暴露",
      search: "環境",
      test: (entry) =>
        /\b(?:heat[- ]stroke|heat exhaustion|heat illness|frostbite|cold injur(?:y|ies)|hypothermia|altitude sickness|decompression (?:injur(?:y|ies)|sickness)|dehydration|sun-related injury|noise-induced hearing loss|light injury|sound injury|microwave injury|electric shock|break shock|induction shock|snake bite|scorpion sting|spider bite|venomous fishes sting|mushroom poisoning|carbon monoxide poisoning)\b/i.test(
          entry.source_text
        ) ||
        /中暑|熱衰竭|凍瘡|低體溫|高空病|高山性|減壓病|脫水|日光|噪音|光照射|聲震|微波|電擊|斷電|感應電|蛇咬|蠍螫|蜘蛛咬|毒魚|蕈中毒|一氧化碳中毒/.test(
          entry.target_text
        ),
    },
    {
      id: "psychosis",
      en: "psychosis",
      zh: "精神病",
      search: "精神病",
      test: (entry) => /\bpsychos[ie]s\b/i.test(entry.source_text) || /精神病/.test(entry.target_text),
    },
    {
      id: "depression",
      en: "depression / mood",
      zh: "抑鬱與情緒",
      search: "抑鬱",
      test: (entry) =>
        /\bdepressi\w*\b/i.test(entry.source_text) || /抑鬱|憂鬱|抑鬱/.test(entry.target_text),
    },
    {
      id: "anxiety",
      en: "anxiety",
      zh: "焦慮",
      search: "焦慮",
      test: (entry) =>
        /\banxiety\b/i.test(entry.source_text) || /焦慮/.test(entry.target_text),
    },
    {
      id: "rehabilitation",
      en: "rehabilitation",
      zh: "復健",
      search: "復健",
      test: (entry) =>
        /\brehabilitat\w*\b/i.test(entry.source_text) || /復健/.test(entry.target_text),
    },
    {
      id: "transfusion",
      en: "transfusion",
      zh: "輸血",
      search: "輸血",
      test: (entry) =>
        /\btransfusion\w*\b/i.test(entry.source_text) || /輸血/.test(entry.target_text),
    },
    {
      id: "ventilation",
      en: "airway / ventilation",
      zh: "氣道與換氣",
      search: "換氣",
      test: (entry) =>
        /\b(?:airways?|ventilat\w*|intubat\w*|respirators?)\b/i.test(
          entry.source_text
        ) ||
        /氣道|呼吸道|換氣|通氣|插管|呼吸器/.test(entry.target_text),
    },
    {
      id: "diarrhea",
      en: "diarrhea",
      zh: "腹瀉",
      search: "腹瀉",
      test: (entry) =>
        /\bdiarrh(?:ea|oea)\b/i.test(entry.source_text) || /腹瀉/.test(entry.target_text),
    },
  ];
  const FAMILY_BY_ID = new Map(FAMILIES.map((family) => [family.id, family]));

  const CATEGORY_COLORS = {
    medical_treatment: "#367f86",
    combat_casualty: "#4d8eb5",
    critical_care: "#2e6d90",
    cbrn_exposure: "#5f8e7f",
    environmental_injury: "#7a9e91",
    infectious_disease: "#4c7d6e",
    psych_rehab: "#4f7482",
  };

  const FORM_COLORS = {
    single_equivalent: "#a9cec4",
    synonym_set: "#a7cedf",
    eponym_retained: "#4d8eb5",
    hybrid_notation: "#497c6d",
  };

  const elements = {
    search: document.getElementById("searchInput"),
    category: document.getElementById("categoryFilter"),
    checked: document.getElementById("checkedFilter"),
    form: document.getElementById("formFilter"),
    region: document.getElementById("regionFilter"),
    vizTabs: Array.from(document.querySelectorAll(".visualization-tab")),
    vizPanels: Array.from(document.querySelectorAll(".visual-panel")),
    reset: document.getElementById("resetFilters"),
    resultSummary: document.getElementById("resultSummary"),
    activeFilters: document.getElementById("activeFilters"),
    copyView: document.getElementById("copyView"),
    familyCount: document.getElementById("familyCount"),
    familyCountValue: document.getElementById("familyCountValue"),
    minWeight: document.getElementById("minWeight"),
    minWeightValue: document.getElementById("minWeightValue"),
    resetNetwork: document.getElementById("resetNetwork"),
    network: document.getElementById("networkChart"),
    networkTooltip: document.getElementById("networkTooltip"),
    networkEmpty: document.getElementById("networkEmpty"),
    treeMetric: document.getElementById("treeMetric"),
    treemap: document.getElementById("treemapChart"),
    treemapEmpty: document.getElementById("treemapEmpty"),
    morphologyLayout: document.getElementById("morphologyLayout"),
    morphologyBars: document.getElementById("morphologyBars"),
    morphologyDetail: document.getElementById("morphologyDetail"),
    morphologyEmpty: document.getElementById("morphologyEmpty"),
    morphologyTotal: document.getElementById("morphologyTotal"),
    tableBody: document.getElementById("termTableBody"),
    tableEmpty: document.getElementById("tableEmpty"),
    tableCount: document.getElementById("tableCount"),
    pageSummary: document.getElementById("pageSummary"),
    pagination: document.getElementById("pagination"),
    exportCsv: document.getElementById("exportCsv"),
    clearEmpty: document.getElementById("clearEmpty"),
    heroTotal: document.getElementById("heroTotal"),
    heroSourceRows: document.getElementById("heroSourceRows"),
    heroRegional: document.getElementById("heroRegional"),
    heroSourceVariants: document.getElementById("heroSourceVariants"),
  };

  const validCategories = new Set(["all", ...CATEGORY_ORDER]);
  const validFamilies = new Set(["all", ...FAMILY_BY_ID.keys()]);
  const validForms = new Set(["all", ...FORM_ORDER]);
  const validChecked = new Set(["all", "yes", "no"]);
  const validRegions = new Set([
    "all",
    "difference",
    "mainland",
    "hong_kong",
    "taiwan",
  ]);
  const validVisualizations = new Set([
    "network",
    "tree",
    "morphology",
  ]);
  const validMorphemes = new Set(MORPHEMES.map((pattern) => pattern.id));
  const REGION_LABELS = {
    mainland: { en: "Mainland China", shortEn: "CN", zh: "中國大陸", shortZh: "陸" },
    hong_kong: { en: "Hong Kong", shortEn: "HK", zh: "香港", shortZh: "港" },
    taiwan: { en: "Taiwan", shortEn: "TW", zh: "台灣", shortZh: "台" },
  };
  const REGION_TAB_ORDER = ["hong_kong", "taiwan", "mainland"];
  const params = new URLSearchParams(window.location.search);

  const state = {
    q: params.get("q") || "",
    category: validCategories.has(params.get("category"))
      ? params.get("category")
      : "all",
    checked: validChecked.has(params.get("checked"))
      ? params.get("checked")
      : "all",
    form: validForms.has(params.get("form")) ? params.get("form") : "all",
    region: validRegions.has(params.get("region"))
      ? params.get("region")
      : "all",
    family: validFamilies.has(params.get("family"))
      ? params.get("family")
      : "all",
    viz: validVisualizations.has(params.get("viz"))
      ? params.get("viz")
      : "network",
    sort: params.get("sort") || "source_text",
    dir: params.get("dir") === "desc" ? "desc" : "asc",
    page: Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1),
    families: Math.min(
      20,
      Math.max(4, Number.parseInt(params.get("families") || "10", 10) || 10)
    ),
    minWeight: Math.min(
      8,
      Math.max(1, Number.parseInt(params.get("weight") || "1", 10) || 1)
    ),
    treeMetric: params.get("tree") === "share" ? "share" : "count",
    morpheme: validMorphemes.has(params.get("morph"))
      ? params.get("morph")
      : "property",
  };

  let payload = null;
  let entries = [];
  let filtered = [];
  let networkPinned = new Map();
  const CHECK_STORAGE_KEY = "medterm-human-checks-v1";
  const userChecks = loadUserChecks();

  function isZh() {
    return document.documentElement.classList.contains("lang-zh");
  }

  function labelFor(type, key) {
    const item = TERMS[type]?.[key];
    if (!item) return key;
    return isZh() ? item.zh : item.en;
  }

  function shortLabelFor(type, key) {
    const item = TERMS[type]?.[key];
    if (!item) return key;
    return isZh() ? item.shortZh || item.zh : item.shortEn || item.en;
  }

  function checkedLabel(value) {
    return isZh() ? TERMS.checked[value].zh : TERMS.checked[value].en;
  }

  function regionalVariantForm(variant) {
    return variant.zh_hant || variant.zh_hans || "";
  }

  function regionalRoleLabel(variant, region) {
    const role = variant.regions?.[region] || "";
    const roleText =
      role === "standardized"
        ? isZh()
          ? "規範詞"
          : "standardized"
        : role === "cross_strait"
          ? isZh()
            ? "兩岸對照來源"
            : "cross-strait source"
          : isZh()
            ? "廣泛使用"
            : "widely used";
    if (role === "cross_strait") return roleText;
    return variant.source_label
      ? `${roleText} · ${variant.source_label}`
      : roleText;
  }

  function sourceCode(sourceFile) {
    const file = String(sourceFile || "");
    if (file.includes("心理學")) return "PSY";
    if (file.includes("病理")) return "PATH";
    if (file.includes("醫事檢驗")) return "LAB";
    const medical = file.match(/醫學名詞壓縮檔_(\d)/);
    if (medical) return `MED${medical[1]}`;
    if (file.includes("兩岸")) return "X";
    if (file.toLowerCase().includes("esaurus")) return "eS";
    return "SRC";
  }

  function checkKey(entry) {
    return entry.source_text.trim().toLocaleLowerCase();
  }

  function loadUserChecks() {
    try {
      return JSON.parse(localStorage.getItem(CHECK_STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveUserChecks() {
    try {
      localStorage.setItem(CHECK_STORAGE_KEY, JSON.stringify(userChecks));
    } catch {
      // Checking still works for the current session if storage is unavailable.
    }
  }

  function isHumanChecked(entry) {
    const stored = userChecks[checkKey(entry)];
    return typeof stored === "boolean" ? stored : entry.human_checked === "yes";
  }

  function toggleHumanCheck(entry) {
    userChecks[checkKey(entry)] = !isHumanChecked(entry);
    saveUserChecks();
    updateAll();
  }

  function normalize(value) {
    return String(value ?? "").toLocaleLowerCase();
  }

  function compareText(a, b) {
    return String(a ?? "").localeCompare(String(b ?? ""), isZh() ? "zh-Hant" : "en", {
      numeric: true,
      sensitivity: "base",
    });
  }

  function applyFilters() {
    const query = normalize(state.q.trim());
    const activeFamily =
      state.family === "all" ? null : FAMILY_BY_ID.get(state.family);
    filtered = entries.filter((entry) => {
      if (state.category !== "all" && entry.category !== state.category) return false;
      if (
        state.checked !== "all" &&
        (isHumanChecked(entry) ? "yes" : "no") !== state.checked
      ) {
        return false;
      }
      if (state.form !== "all" && entry.translation_form !== state.form) return false;
      if (state.region === "difference") {
        if (!entry.regional?.has_region_difference) return false;
      } else if (
        state.region !== "all" &&
        !entry.regional?.by_region?.[state.region]?.length
      ) {
        return false;
      }
      if (activeFamily && !activeFamily.test(entry)) return false;
      if (!query) return true;

      const regionalForms = entry.regional
        ? entry.regional.variants.flatMap((variant) => [
            variant.zh_hant,
            variant.zh_hans,
          ])
        : [];
      const sourceForms = (entry.source_variants || []).map(
        (variant) => variant.target_text
      );
      const haystack = [
        entry.source_text,
        entry.target_text,
        entry.key_term,
        entry.source_id,
        ...regionalForms,
        ...sourceForms,
      ]
        .join(" ")
        .toLocaleLowerCase();
      return haystack.includes(query);
    });

    const maxPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.page = Math.min(state.page, maxPage);
  }

  function setParams() {
    const next = new URLSearchParams();
    if (state.q) next.set("q", state.q);
    if (state.category !== "all") next.set("category", state.category);
    if (state.checked !== "all") next.set("checked", state.checked);
    if (state.form !== "all") next.set("form", state.form);
    if (state.region !== "all") next.set("region", state.region);
    if (state.family !== "all") next.set("family", state.family);
    if (state.viz !== "network") next.set("viz", state.viz);
    if (state.sort !== "source_text") next.set("sort", state.sort);
    if (state.dir !== "asc") next.set("dir", state.dir);
    if (state.page > 1) next.set("page", String(state.page));
    if (state.families !== 10) next.set("families", String(state.families));
    if (state.minWeight !== 1) next.set("weight", String(state.minWeight));
    if (state.treeMetric !== "count") next.set("tree", state.treeMetric);
    if (state.morpheme !== "property") next.set("morph", state.morpheme);

    const query = next.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${
      window.location.hash
    }`;
    try {
      window.history.replaceState(null, "", nextUrl);
    } catch {
      // Some browsers restrict history changes for direct file:// pages.
    }
  }

  function syncControls() {
    elements.search.value = state.q;
    elements.category.value = state.category;
    elements.checked.value = state.checked;
    elements.form.value = state.form;
    elements.region.value = state.region;
    elements.familyCount.value = String(state.families);
    elements.familyCountValue.value = String(state.families);
    elements.minWeight.value = String(state.minWeight);
    elements.minWeightValue.value = String(state.minWeight);
    elements.treeMetric.value = state.treeMetric;
    elements.vizTabs.forEach((tab) => {
      const active = tab.dataset.viz === state.viz;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    elements.vizPanels.forEach((panel) => {
      panel.hidden = panel.dataset.viz !== state.viz;
    });
    elements.search.placeholder = isZh()
      ? "例如：創傷、休克、傷、休克"
      : "Try: trauma, shock, 傷, 休克";
  }

  function orderCategoriesByFrequency() {
    const counts = payload.meta.category_counts || {};
    CATEGORY_ORDER.sort(
      (left, right) =>
        (counts[right] || 0) - (counts[left] || 0) ||
        compareText(TERMS.category[left]?.shortEn, TERMS.category[right]?.shortEn)
    );

    const allOption = elements.category.querySelector('option[value="all"]');
    const options = new Map(
      [...elements.category.options].map((option) => [option.value, option])
    );
    elements.category.replaceChildren(allOption);
    CATEGORY_ORDER.forEach((category) => {
      const option = options.get(category);
      if (!option) return;
      option.dataset.baseLabel ||= option.textContent.trim();
      option.textContent = `${option.dataset.baseLabel} · ${(
        counts[category] || 0
      ).toLocaleString()}`;
      elements.category.append(option);
    });
  }

  function resetFilters() {
    state.q = "";
    state.category = "all";
    state.checked = "all";
    state.form = "all";
    state.region = "all";
    state.family = "all";
    state.page = 1;
    syncControls();
    updateAll();
  }

  function updateAll(options = {}) {
    applyFilters();
    syncControls();
    if (options.updateUrl !== false) setParams();
    renderSummary();
    renderActiveFilters();
    renderNetwork();
    renderTreemap();
    renderMorphology();
    syncVisualization();
    renderTable();
  }

  function syncVisualization() {
    elements.vizTabs.forEach((tab) => {
      const active = tab.dataset.viz === state.viz;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    elements.vizPanels.forEach((panel) => {
      panel.hidden = panel.dataset.viz !== state.viz;
    });

    window.requestAnimationFrame(() => {
      if (state.viz === "network") renderNetwork();
      if (state.viz === "tree") renderTreemap();
      if (state.viz === "morphology") renderMorphology();
    });
  }

  function renderSummary() {
    const total = filtered.length;
    const checked = filtered.filter(isHumanChecked).length;
    const regional = filtered.filter(
      (entry) => entry.regional?.has_region_difference
    ).length;
    const sourceVariants = filtered.filter(
      (entry) => entry.source_variants?.length
    ).length;
    elements.resultSummary.textContent = isZh()
      ? `顯示 ${total}／${entries.length} 個詞條 · ${checked} 個由使用者核對 · ${regional} 個有地區差異 · ${sourceVariants} 個有其他譯法`
      : `Showing ${total} of ${entries.length} word entries · ${checked} user-checked · ${regional} with regional differences · ${sourceVariants} with source variants`;
    elements.tableCount.textContent = isZh() ? `${total} 列` : `${total} rows`;
  }

  function createChip(text, onRemove) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter-chip";
    button.textContent = `${text} ×`;
    button.addEventListener("click", onRemove);
    return button;
  }

  function renderActiveFilters() {
    elements.activeFilters.replaceChildren();
    if (state.q) {
      elements.activeFilters.append(
        createChip(`“${state.q}”`, () => {
          state.q = "";
          state.page = 1;
          updateAll();
        })
      );
    }
    if (state.family !== "all") {
      const family = FAMILY_BY_ID.get(state.family);
      if (family) {
        elements.activeFilters.append(
          createChip(isZh() ? family.zh : family.en, () => {
            state.family = "all";
            state.page = 1;
            updateAll();
          })
        );
      }
    }
    if (state.category !== "all") {
      elements.activeFilters.append(
        createChip(labelFor("category", state.category), () => {
          state.category = "all";
          state.page = 1;
          updateAll();
        })
      );
    }
    if (state.form !== "all") {
      elements.activeFilters.append(
        createChip(labelFor("form", state.form), () => {
          state.form = "all";
          state.page = 1;
          updateAll();
        })
      );
    }
    if (state.checked !== "all") {
      elements.activeFilters.append(
        createChip(checkedLabel(state.checked), () => {
          state.checked = "all";
          state.page = 1;
          updateAll();
        })
      );
    }
    if (state.region !== "all") {
      const regionText =
        state.region === "difference"
          ? isZh()
            ? "有地區差異"
            : "Regional difference"
          : isZh()
            ? REGION_LABELS[state.region].zh
            : REGION_LABELS[state.region].en;
      elements.activeFilters.append(
        createChip(regionText, () => {
          state.region = "all";
          state.page = 1;
          updateAll();
        })
      );
    }
  }

  function familyStats(data) {
    return FAMILIES.map((family) => {
      const matching = data.filter(family.test);
      const byCategory = Object.fromEntries(
        CATEGORY_ORDER.map((category) => [
          category,
          matching.filter((entry) => entry.category === category).length,
        ])
      );
      return {
        ...family,
        count: matching.length,
        byCategory,
      };
    })
      .filter((family) => family.count > 0)
      .sort((a, b) => b.count - a.count || compareText(a.zh, b.zh));
  }

  function svgElement(tag, attrs = {}) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (value !== undefined && value !== null) element.setAttribute(key, String(value));
    });
    return element;
  }

  function addText(parent, text, attrs = {}) {
    const node = svgElement("text", attrs);
    node.textContent = text;
    parent.append(node);
    return node;
  }

  function clearNetwork() {
    while (elements.network.firstChild) elements.network.firstChild.remove();
  }

  function renderNetwork() {
    const width = Math.max(320, elements.network.parentElement.clientWidth);
    const height = width < 620 ? 410 : 480;
    elements.network.setAttribute("viewBox", `0 0 ${width} ${height}`);
    clearNetwork();
    elements.network.setAttribute(
      "aria-label",
      isZh()
        ? "照護領域與中文術語家族的加權關係網絡"
        : "Weighted network linking care domains to Chinese term families"
    );

    const stats = familyStats(filtered).slice(0, state.families);
    const links = [];
    stats.forEach((family) => {
      CATEGORY_ORDER.forEach((category) => {
        const weight = family.byCategory[category];
        if (weight >= state.minWeight) {
          links.push({ family: family.id, category, weight });
        }
      });
    });

    if (!filtered.length || !stats.length || !links.length) {
      elements.networkEmpty.hidden = false;
      return;
    }
    elements.networkEmpty.hidden = true;

    const categoriesInView = CATEGORY_ORDER.filter((category) =>
      links.some((link) => link.category === category)
    );
    const catX = width < 620 ? 48 : Math.min(118, width * 0.12);
    const famX = width - (width < 620 ? 42 : Math.min(140, width * 0.14));
    const catNodes = new Map();
    const familyNodes = new Map();
    const graphTop = 18;
    const graphBottom = height - 42;
    const graphHeight = graphBottom - graphTop;

    categoriesInView.forEach((category, index) => {
      const key = `cat:${category}`;
      const pinned = networkPinned.get(key);
      catNodes.set(category, {
        id: key,
        type: "category",
        key: category,
        x: pinned?.x ?? catX,
        y:
          pinned?.y ??
          graphTop +
            ((index + 0.5) * graphHeight) /
              Math.max(1, categoriesInView.length),
        pinned: Boolean(pinned),
      });
    });

    stats.forEach((family, index) => {
      const key = `family:${family.id}`;
      const pinned = networkPinned.get(key);
      familyNodes.set(family.id, {
        id: key,
        type: "family",
        key: family.id,
        family,
        x: pinned?.x ?? famX,
        y:
          pinned?.y ??
          graphTop + ((index + 0.5) * graphHeight) / Math.max(1, stats.length),
        pinned: Boolean(pinned),
      });
    });

    const graph = svgElement("g", { class: "graph-links" });
    links.forEach((link) => {
      const from = catNodes.get(link.category);
      const to = familyNodes.get(link.family);
      if (!from || !to) return;
      const mid = (from.x + to.x) / 2;
      const path = svgElement("path", {
        class: "network-link",
        d: `M ${from.x} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${to.x} ${to.y}`,
        "stroke-width": 0.5 + Math.min(5, link.weight * 0.85),
        opacity: 0.12 + Math.min(0.55, link.weight * 0.09),
      });
      const title = svgElement("title");
      title.textContent = `${labelFor("category", link.category)} ↔ ${
        isZh() ? to.family.zh : to.family.en
      }: ${link.weight}`;
      path.append(title);
      graph.append(path);
    });
    elements.network.append(graph);

    const nodeLayer = svgElement("g", { class: "graph-nodes" });
    elements.network.append(nodeLayer);

    catNodes.forEach((node) => {
      const group = svgElement("g", {
        class: "network-node category-node",
        tabindex: "0",
        role: "button",
        "aria-label": labelFor("category", node.key),
      });
      const circle = svgElement("circle", {
        class: "node-shape",
        cx: node.x,
        cy: node.y,
        r: width < 620 ? 17 : 22,
        fill: CATEGORY_COLORS[node.key],
      });
      group.append(circle);
      addText(group, String(CATEGORY_ORDER.indexOf(node.key) + 1).padStart(2, "0"), {
        x: node.x,
        y: node.y + 3,
        "text-anchor": "middle",
        "font-family": "var(--mono)",
        "font-size": width < 620 ? 7 : 8,
        fill: "#fbfffd",
        "pointer-events": "none",
      });
      addText(group, shortLabelFor("category", node.key), {
        x: node.x,
        y: node.y + (width < 620 ? 31 : 38),
        "text-anchor": "middle",
        class: "node-label category",
        style:
          width < 620
            ? "fill:var(--ink);font-size:7px;paint-order:stroke;stroke:var(--white);stroke-width:2px"
            : "",
      });
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectCategoryNode(node);
        }
      });
      attachDrag(group, node);
      nodeLayer.append(group);
    });

    familyNodes.forEach((node) => {
      const group = svgElement("g", {
        class: "network-node family-node",
        tabindex: "0",
        role: "button",
        "aria-label": `${isZh() ? node.family.zh : node.family.en}: ${
          node.family.count
        } ${isZh() ? "條術語" : "terms"}`,
      });
      const circle = svgElement("circle", {
        class: "node-shape",
        cx: node.x,
        cy: node.y,
        r: width < 620 ? 8 : 10,
        fill: "#edf5f4",
        stroke: "#4c7d6e",
      });
      group.append(circle);
      addText(group, isZh() ? node.family.zh : node.family.en, {
        x: node.x - (width < 620 ? 13 : 17),
        y: node.y + 3,
        "text-anchor": "end",
        class: "node-label",
      });
      addText(group, String(node.family.count), {
        x: node.x + (width < 620 ? 13 : 17),
        y: node.y + 3,
        "text-anchor": "start",
        class: "node-sub-label",
      });
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectFamilyNode(node);
        }
      });
      attachDrag(group, node);
      nodeLayer.append(group);
    });

    const legend = svgElement("g", { class: "graph-legend" });
    addText(legend, isZh() ? "線寬＝共現術語數" : "LINE WIDTH = TERMS IN BOTH", {
      x: 14,
      y: height - 12,
    });
    addText(legend, isZh() ? "圓點＝術語家族" : "DOT = TERM FAMILY", {
      x: width - 14,
      y: height - 12,
      "text-anchor": "end",
    });
    elements.network.append(legend);
  }

  function selectCategoryNode(node) {
    state.category = state.category === node.key ? "all" : node.key;
    state.page = 1;
    updateAll();
  }

  function selectFamilyNode(node) {
    state.q = "";
    state.family =
      state.family === node.family.id ? "all" : node.family.id;
    state.page = 1;
    updateAll();
    document.querySelector(".data-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function attachDrag(group, node) {
    let drag = null;
    group.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const point = clientToSvg(event);
      drag = {
        startX: point.x,
        startY: point.y,
        nodeX: node.x,
        nodeY: node.y,
        moved: false,
      };
      node.pinned = true;
      group.setPointerCapture?.(event.pointerId);
    });
    group.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const point = clientToSvg(event);
      const dx = point.x - drag.startX;
      const dy = point.y - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      node.x = drag.nodeX + dx;
      node.y = drag.nodeY + dy;

      const circle = group.querySelector("circle");
      circle?.setAttribute("cx", node.x);
      circle?.setAttribute("cy", node.y);
      const texts = group.querySelectorAll("text");
      if (node.type === "category") {
        if (texts[0]) {
          texts[0].setAttribute("x", node.x);
          texts[0].setAttribute("y", node.y + 3);
        }
        if (texts[1]) {
          texts[1].setAttribute("x", node.x);
          texts[1].setAttribute("y", node.y + 38);
        }
      } else {
        if (texts[0]) texts[0].setAttribute("y", node.y + 3);
        if (texts[1]) texts[1].setAttribute("y", node.y + 3);
        if (texts[0]) texts[0].setAttribute("x", node.x - 17);
        if (texts[1]) texts[1].setAttribute("x", node.x + 17);
      }
    });
    group.addEventListener("pointerup", () => {
      if (!drag) return;
      networkPinned.set(node.id, { x: node.x, y: node.y });
      const moved = drag.moved;
      drag = null;
      if (moved) {
        renderNetwork();
      } else {
        if (node.type === "category") selectCategoryNode(node);
        else selectFamilyNode(node);
      }
    });
    group.addEventListener("pointercancel", () => {
      drag = null;
    });
  }

  function clientToSvg(event) {
    const point = elements.network.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = elements.network.getScreenCTM();
    if (!matrix) return { x: point.x, y: point.y };
    const transformed = point.matrixTransform(matrix.inverse());
    return { x: transformed.x, y: transformed.y };
  }

  function groupCounts(data, key) {
    const counts = new Map();
    CATEGORY_ORDER.forEach((category) => {
      FORM_ORDER.forEach((form) => counts.set(`${category}|${form}`, 0));
    });
    data.forEach((entry) => {
      const composite = `${entry.category}|${entry.translation_form}`;
      counts.set(composite, (counts.get(composite) || 0) + 1);
    });
    if (key === "category") {
      return Object.fromEntries(
        CATEGORY_ORDER.map((category) => [
          category,
          FORM_ORDER.reduce(
            (sum, form) => sum + (counts.get(`${category}|${form}`) || 0),
            0
          ),
        ])
      );
    }
    return Object.fromEntries(
      FORM_ORDER.map((form) => [
        form,
        CATEGORY_ORDER.reduce(
          (sum, category) => sum + (counts.get(`${category}|${form}`) || 0),
          0
        ),
      ])
    );
  }

  function squarify(items, bounds) {
    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (!total || bounds.w <= 0 || bounds.h <= 0) return [];
    const scale = (bounds.w * bounds.h) / total;
    const remaining = items
      .filter((item) => item.value > 0)
      .map((item) => ({ ...item, area: item.value * scale }));
    const output = [];
    let rect = { ...bounds };

    while (remaining.length) {
      if (!remaining.length || rect.w <= 0 || rect.h <= 0) break;
      const side = Math.min(rect.w, rect.h);
      const row = [remaining.shift()];
      let rowArea = row[0].area;
      let currentWorst = aspectWorst(row, rowArea, side);

      while (remaining.length) {
        const candidate = remaining[0];
        const nextRow = [...row, candidate];
        const nextArea = rowArea + candidate.area;
        const nextWorst = aspectWorst(nextRow, nextArea, side);
        if (nextWorst > currentWorst) break;
        row.push(remaining.shift());
        rowArea = nextArea;
        currentWorst = nextWorst;
      }

      output.push(...layoutRow(row, rowArea, rect));
      const rowWidth =
        rect.w >= rect.h
          ? rowArea / Math.max(1, rect.h)
          : rowArea / Math.max(1, rect.w);
      rect =
        rect.w >= rect.h
          ? { x: rect.x + rowWidth, y: rect.y, w: rect.w - rowWidth, h: rect.h }
          : { x: rect.x, y: rect.y + rowWidth, w: rect.w, h: rect.h - rowWidth };
    }
    return output;
  }

  function aspectWorst(row, area, side) {
    if (!row.length || !area) return Number.POSITIVE_INFINITY;
    const max = Math.max(...row.map((item) => item.area));
    const min = Math.min(...row.map((item) => item.area));
    const side2 = side * side;
    const area2 = area * area;
    return Math.max((side2 * max) / area2, area2 / (side2 * min));
  }

  function layoutRow(row, rowArea, rect) {
    const fixed = rowArea / (rect.w >= rect.h ? rect.h : rect.w);
    let offset = rect.w >= rect.h ? rect.y : rect.x;
    return row.map((item) => {
      const cross = item.area / Math.max(0.001, fixed);
      const cell =
        rect.w >= rect.h
          ? { x: rect.x, y: offset, w: fixed, h: cross }
          : { x: offset, y: rect.y, w: cross, h: fixed };
      offset += cross;
      return { ...item, ...cell };
    });
  }

  function renderTreemap() {
    elements.treemap.replaceChildren();
    if (!filtered.length) {
      elements.treemapEmpty.hidden = false;
      return;
    }
    elements.treemapEmpty.hidden = true;

    const box = {
      x: 0,
      y: 0,
      w: Math.max(280, elements.treemap.clientWidth),
      h: elements.treemap.clientHeight,
    };
    const catCounts = groupCounts(filtered, "category");
    const categoryItems = CATEGORY_ORDER.map((category) => ({
      category,
      value:
        state.treeMetric === "share"
          ? 1
          : Math.max(0, catCounts[category] || 0),
      total: catCounts[category] || 0,
    })).filter((item) => item.total > 0);

    if (!categoryItems.length) {
      elements.treemapEmpty.hidden = false;
      return;
    }

    const groups = squarify(
      categoryItems.sort((a, b) => b.value - a.value),
      box
    );

    groups.forEach((group) => {
      if (group.w < 1 || group.h < 1) return;
      const inner = {
        x: group.x + 2,
        y: group.y + 24,
        w: Math.max(1, group.w - 4),
        h: Math.max(1, group.h - 26),
      };
      const counts = FORM_ORDER.map((form) => ({
        form,
        value:
          state.treeMetric === "share"
            ? filtered.filter(
                (entry) =>
                  entry.category === group.category &&
                  entry.translation_form === form
              ).length / Math.max(1, group.total)
            : filtered.filter(
                (entry) =>
                  entry.category === group.category &&
                  entry.translation_form === form
              ).length,
      })).filter((item) => item.value > 0);

      squarify(
        counts.sort((a, b) => b.value - a.value),
        inner
      ).forEach((leaf) => {
        if (leaf.w < 2 || leaf.h < 2) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "tree-cell";
        button.dataset.depth = "1";
        button.style.left = `${leaf.x}px`;
        button.style.top = `${leaf.y}px`;
        button.style.width = `${Math.max(1, leaf.w - 2)}px`;
        button.style.height = `${Math.max(1, leaf.h - 2)}px`;
        button.style.background = FORM_COLORS[leaf.form];
        const count = filtered.filter(
          (entry) =>
            entry.category === group.category &&
            entry.translation_form === leaf.form
        ).length;
        button.setAttribute(
          "aria-label",
          `${labelFor("category", group.category)}, ${labelFor(
            "form",
            leaf.form
          )}: ${count}`
        );

        if (leaf.w > 62 && leaf.h > 40) {
          const strong = document.createElement("strong");
          strong.textContent =
            leaf.w > 115
              ? labelFor("form", leaf.form)
              : shortLabelFor("form", leaf.form);
          const countLabel = document.createElement("span");
          countLabel.textContent = `${count} · ${
            Math.round((count / Math.max(1, group.total)) * 100)
          }%`;
          button.append(strong, countLabel);
        }

        button.addEventListener("click", () => {
          state.category = group.category;
          state.form = leaf.form;
          state.page = 1;
          updateAll();
        });
        elements.treemap.append(button);
      });

      const groupLabel = document.createElement("div");
      groupLabel.className = "tree-group-label";
      groupLabel.style.left = `${group.x + 7}px`;
      groupLabel.style.top = `${group.y + 5}px`;
      groupLabel.style.background = CATEGORY_COLORS[group.category];
      groupLabel.style.color = "#fbfffd";
      groupLabel.textContent = `${shortLabelFor("category", group.category)} · ${
        group.total
      }`;
      elements.treemap.append(groupLabel);
    });
  }

  function mixColor(start, end, amount) {
    const mix = start.map((value, index) =>
      Math.round(value + (end[index] - value) * amount)
    );
    return `rgb(${mix.join(",")})`;
  }

  function renderHeatmap() {
    elements.heatmap.replaceChildren();
    if (!filtered.length) {
      elements.heatmapEmpty.hidden = false;
      elements.heatMax.textContent = "0";
      return;
    }
    elements.heatmapEmpty.hidden = true;

    const counts = new Map();
    CATEGORY_ORDER.forEach((category) => {
      FORM_ORDER.forEach((form) => counts.set(`${category}|${form}`, 0));
    });
    filtered.forEach((entry) => {
      const key = `${entry.category}|${entry.translation_form}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const max = Math.max(...counts.values());
    elements.heatMax.textContent = String(max);

    const header = document.createElement("div");
    header.className = "heat-row header";
    const blank = document.createElement("span");
    blank.setAttribute("aria-hidden", "true");
    header.append(blank);
    FORM_ORDER.forEach((form) => {
      const label = document.createElement("span");
      label.textContent = shortLabelFor("form", form);
      header.append(label);
    });
    elements.heatmap.append(header);

    CATEGORY_ORDER.forEach((category) => {
      const row = document.createElement("div");
      row.className = "heat-row";
      const rowLabel = document.createElement("span");
      rowLabel.className = "row-label";
      rowLabel.textContent = shortLabelFor("category", category);
      row.append(rowLabel);

      FORM_ORDER.forEach((form) => {
        const count = counts.get(`${category}|${form}`) || 0;
        const ratio = max ? count / max : 0;
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "heat-cell";
        cell.textContent = String(count);
        cell.style.background = mixColor(
          [229, 231, 220],
          ratio > 0.68 ? [77, 142, 181] : [76, 125, 110],
          Math.sqrt(ratio)
        );
        cell.style.color = ratio > 0.62 ? "#fbfffd" : "var(--ink)";
        cell.setAttribute(
          "aria-label",
          `${labelFor("category", category)}, ${labelFor("form", form)}: ${count}`
        );
        cell.title = cell.getAttribute("aria-label");
        cell.addEventListener("click", () => {
          state.category = category;
          state.form = form;
          state.page = 1;
          updateAll();
        });
        row.append(cell);
      });
      elements.heatmap.append(row);
    });
  }

  function renderSankey() {
    const width = Math.max(320, elements.sankey.parentElement.clientWidth);
    const height = 470;
    elements.sankey.replaceChildren();
    elements.sankey.setAttribute("viewBox", `0 0 ${width} ${height}`);
    elements.sankey.setAttribute(
      "aria-label",
      isZh()
        ? "照護領域流向術語形式的 Sankey 圖"
        : "Sankey flow from care domains to term forms"
    );

    if (!filtered.length) {
      elements.sankeyEmpty.hidden = false;
      return;
    }
    elements.sankeyEmpty.hidden = true;

    const counts = new Map();
    CATEGORY_ORDER.forEach((category) =>
      FORM_ORDER.forEach((form) => counts.set(`${category}|${form}`, 0))
    );
    filtered.forEach((entry) => {
      const key = `${entry.category}|${entry.translation_form}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    const leftTotals = CATEGORY_ORDER.map((category) => ({
      key: category,
      total: FORM_ORDER.reduce(
        (sum, form) => sum + counts.get(`${category}|${form}`),
        0
      ),
    })).filter((row) => row.total);
    const rightTotals = FORM_ORDER.map((form) => ({
      key: form,
      total: CATEGORY_ORDER.reduce(
        (sum, category) => sum + counts.get(`${category}|${form}`),
        0
      ),
    })).filter((row) => row.total);

    if (!leftTotals.length || !rightTotals.length) {
      elements.sankeyEmpty.hidden = false;
      return;
    }

    const top = 24;
    const bottom = 26;
    const leftX = width < 620 ? 58 : Math.min(130, width * 0.14);
    const rightX = width - (width < 620 ? 64 : Math.min(160, width * 0.17));
    const nodeWidth = 8;
    const groupGap = 18;
    const usable =
      height -
      top -
      bottom -
      groupGap * (Math.max(leftTotals.length, rightTotals.length) - 1);
    const scale = usable / filtered.length;

    const leftNodes = new Map();
    let cursor = top;
    leftTotals.forEach((row) => {
      const h = row.total * scale;
      leftNodes.set(row.key, { x: leftX, y: cursor, h, total: row.total });
      cursor += h + groupGap;
    });

    const rightNodes = new Map();
    cursor = top;
    rightTotals.forEach((row) => {
      const h = row.total * scale;
      rightNodes.set(row.key, { x: rightX, y: cursor, h, total: row.total });
      cursor += h + groupGap;
    });

    const sourceCursors = new Map(
      [...leftNodes].map(([key, node]) => [key, node.y])
    );
    const targetCursors = new Map(
      [...rightNodes].map(([key, node]) => [key, node.y])
    );

    const links = [];
    CATEGORY_ORDER.forEach((category) => {
      FORM_ORDER.forEach((form) => {
        const count = counts.get(`${category}|${form}`) || 0;
        if (!count || !leftNodes.has(category) || !rightNodes.has(form)) return;
        const sourceY = sourceCursors.get(category);
        const targetY = targetCursors.get(form);
        const thickness = count * scale;
        links.push({ category, form, count, sourceY, targetY, thickness });
        sourceCursors.set(category, sourceY + thickness);
        targetCursors.set(form, targetY + thickness);
      });
    });

    const flowLayer = svgElement("g");
    links.forEach((link) => {
      const mid = (leftX + nodeWidth + rightX) / 2;
      const path = svgElement("path", {
        d: [
          `M ${leftX + nodeWidth} ${link.sourceY}`,
          `C ${mid} ${link.sourceY}, ${mid} ${link.targetY}, ${rightX} ${link.targetY}`,
          `L ${rightX} ${link.targetY + link.thickness}`,
          `C ${mid} ${link.targetY + link.thickness}, ${mid} ${link.sourceY + link.thickness}, ${leftX + nodeWidth} ${link.sourceY + link.thickness}`,
          "Z",
        ].join(" "),
        fill: CATEGORY_COLORS[link.category],
        opacity: 0.3,
        tabindex: "0",
        role: "button",
        "aria-label": `${labelFor("category", link.category)} → ${labelFor(
          "form",
          link.form
        )}: ${link.count}`,
      });
      path.classList.add("sankey-link");
      const show = (event) => {
        showTooltip(
          elements.sankey,
          elements.sankeyTooltip,
          event,
          `${labelFor("category", link.category)} → ${labelFor(
            "form",
            link.form
          )} · ${link.count}`
        );
      };
      path.addEventListener("pointermove", show);
      path.addEventListener("pointerleave", () => hideTooltip(elements.sankeyTooltip));
      path.addEventListener("click", () => {
        state.category = link.category;
        state.form = link.form;
        state.page = 1;
        updateAll();
      });
      path.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          path.dispatchEvent(new MouseEvent("click"));
        }
      });
      flowLayer.append(path);
    });
    elements.sankey.append(flowLayer);

    const nodeLayer = svgElement("g");
    leftNodes.forEach((node, category) => {
      nodeLayer.append(
        svgElement("rect", {
          x: node.x,
          y: node.y,
          width: nodeWidth,
          height: node.h,
          fill: CATEGORY_COLORS[category],
          class: "sankey-node",
          role: "button",
          tabindex: "0",
          "aria-label": `${labelFor("category", category)}: ${node.total}`,
        })
      );
      addText(nodeLayer, shortLabelFor("category", category), {
        x: node.x - 9,
        y: node.y + node.h / 2 + 3,
        "text-anchor": "end",
        class: "sankey-label",
      });
      addText(nodeLayer, String(node.total), {
        x: node.x - 9,
        y: node.y + node.h / 2 + 14,
        "text-anchor": "end",
        class: "sankey-count",
      });
    });
    rightNodes.forEach((node, form) => {
      nodeLayer.append(
        svgElement("rect", {
          x: node.x,
          y: node.y,
          width: nodeWidth,
          height: node.h,
          fill: FORM_COLORS[form],
          class: "sankey-node",
          role: "button",
          tabindex: "0",
          "aria-label": `${labelFor("form", form)}: ${node.total}`,
        })
      );
      addText(nodeLayer, shortLabelFor("form", form), {
        x: node.x + nodeWidth + 10,
        y: node.y + node.h / 2 + 3,
        class: "sankey-label",
      });
      addText(nodeLayer, String(node.total), {
        x: node.x + nodeWidth + 10,
        y: node.y + node.h / 2 + 14,
        class: "sankey-count",
      });
    });
    elements.sankey.append(nodeLayer);

    elements.sankey.querySelectorAll(".sankey-node").forEach((node, index) => {
      const isLeft = index < leftNodes.size;
      const key = isLeft
        ? [...leftNodes.keys()][index]
        : [...rightNodes.keys()][index - leftNodes.size];
      node.addEventListener("click", () => {
        if (isLeft) state.category = key;
        else state.form = key;
        state.page = 1;
        updateAll();
      });
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          node.dispatchEvent(new MouseEvent("click"));
        }
      });
    });
  }

  function showTooltip(svg, tooltip, event, text) {
    const rect = svg.getBoundingClientRect();
    tooltip.textContent = text;
    tooltip.style.left = `${event.clientX - rect.left}px`;
    tooltip.style.top = `${event.clientY - rect.top}px`;
    tooltip.classList.add("visible");
  }

  function hideTooltip(tooltip) {
    tooltip.classList.remove("visible");
  }

  function renderScatter() {
    const width = Math.max(320, elements.scatter.parentElement.clientWidth);
    const height = 470;
    elements.scatter.replaceChildren();
    elements.scatter.setAttribute("viewBox", `0 0 ${width} ${height}`);
    elements.scatterLegend.replaceChildren();

    if (!filtered.length) {
      elements.scatterEmpty.hidden = false;
      return;
    }
    elements.scatterEmpty.hidden = true;

    const plot = {
      x: width < 620 ? 48 : 60,
      y: 24,
      w: width - (width < 620 ? 68 : 84),
      h: height - 76,
    };
    const points = filtered.map((entry) => ({
      entry,
      x: Math.max(
        1,
        (entry.source_text.match(/[A-Za-z]/g) || []).length
      ),
      y: Math.max(
        1,
        (entry.target_text.match(/[\u3400-\u9fff]/g) || []).length
      ),
    }));
    const maxX = Math.max(10, ...points.map((point) => point.x));
    const maxY = Math.max(6, ...points.map((point) => point.y));
    const xScale = (value) => plot.x + (value / maxX) * plot.w;
    const yScale = (value) => plot.y + plot.h - (value / maxY) * plot.h;

    const grid = svgElement("g", { class: "scatter-grid" });
    for (let index = 0; index <= 4; index += 1) {
      const xValue = (maxX * index) / 4;
      const x = xScale(xValue);
      grid.append(
        svgElement("line", {
          x1: x,
          x2: x,
          y1: plot.y,
          y2: plot.y + plot.h,
        })
      );
      addText(grid, String(Math.round(xValue)), {
        x,
        y: plot.y + plot.h + 18,
        "text-anchor": "middle",
        class: "axis-label",
      });
    }
    for (let index = 0; index <= 4; index += 1) {
      const yValue = (maxY * index) / 4;
      const y = yScale(yValue);
      grid.append(
        svgElement("line", {
          x1: plot.x,
          x2: plot.x + plot.w,
          y1: y,
          y2: y,
        })
      );
      addText(grid, String(Math.round(yValue)), {
        x: plot.x - 10,
        y: y + 3,
        "text-anchor": "end",
        class: "axis-label",
      });
    }
    elements.scatter.append(grid);

    addText(elements.scatter, isZh() ? "英文原文字母數" : "ENGLISH LETTERS", {
      x: plot.x + plot.w / 2,
      y: height - 9,
      "text-anchor": "middle",
      class: "axis-title",
    });
    addText(elements.scatter, isZh() ? "中文字數" : "CHINESE CHARACTERS", {
      x: 14,
      y: plot.y + plot.h / 2,
      "text-anchor": "middle",
      transform: `rotate(-90 14 ${plot.y + plot.h / 2})`,
      class: "axis-title",
    });

    const colorField = state.scatterColor;
    const colorMap =
      colorField === "category" ? CATEGORY_COLORS : FORM_COLORS;
    const pointLayer = svgElement("g");
    points.forEach((point) => {
      const circle = svgElement("circle", {
        cx: xScale(point.x),
        cy: yScale(point.y),
        r: 3.4,
        fill: colorMap[point.entry[colorField]],
        class: "scatter-point",
        role: "button",
        tabindex: "0",
        "aria-label": `${point.entry.source_text} → ${point.entry.target_text}`,
      });
      const show = (event) =>
        showTooltip(
          elements.scatter,
          elements.scatterTooltip,
          event,
          `${point.entry.source_text} → ${point.entry.target_text}`
        );
      circle.addEventListener("pointermove", show);
      circle.addEventListener("pointerleave", () =>
        hideTooltip(elements.scatterTooltip)
      );
      circle.addEventListener("click", () => {
        state.q = point.entry.source_text;
        state.page = 1;
        updateAll();
        document.querySelector(".data-panel")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
      circle.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          circle.dispatchEvent(new MouseEvent("click"));
        }
      });
      pointLayer.append(circle);
    });
    elements.scatter.append(pointLayer);

    const legendItems =
      colorField === "category" ? CATEGORY_ORDER : FORM_ORDER;
    legendItems.forEach((key) => {
      const item = document.createElement("span");
      const swatch = document.createElement("i");
      swatch.style.background = colorMap[key];
      item.append(
        swatch,
        document.createTextNode(
          shortLabelFor(colorField === "category" ? "category" : "form", key)
        )
      );
      elements.scatterLegend.append(item);
    });
  }

  function targetTermForms(entry) {
    return String(entry.target_text || "")
      .split(/[；;，,]/)
      .map((form) => form.replace(/[^\u3400-\u9fff]/g, ""))
      .filter(Boolean);
  }

  function morphPositionFor(entry, glyph) {
    let hasInternal = false;
    let hasTerminal = false;
    targetTermForms(entry).forEach((form) => {
      let index = form.indexOf(glyph);
      while (index >= 0) {
        if (index + glyph.length === form.length) hasTerminal = true;
        else hasInternal = true;
        index = form.indexOf(glyph, index + glyph.length);
      }
    });
    if (hasInternal) return "internal";
    if (hasTerminal) return "terminal";
    return "none";
  }

  function appendBilingual(parent, tagName, english, chinese, className = "") {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    const en = document.createElement("span");
    en.className = "lang-en";
    en.textContent = english;
    const zh = document.createElement("span");
    zh.className = "lang-zh";
    zh.textContent = chinese;
    node.append(en, zh);
    parent.append(node);
    return node;
  }

  function renderMorphology() {
    elements.morphologyBars.replaceChildren();
    elements.morphologyDetail.replaceChildren();

    if (!filtered.length) {
      elements.morphologyLayout.hidden = true;
      elements.morphologyEmpty.hidden = false;
      elements.morphologyTotal.textContent = "0";
      return;
    }

    elements.morphologyLayout.hidden = false;
    elements.morphologyEmpty.hidden = true;
    elements.morphologyTotal.textContent = isZh()
      ? `${filtered.length} 條詞`
      : `${filtered.length} entries`;

    const stats = MORPHEMES.map((pattern) => {
      const rawMatching = filtered.filter((entry) =>
        entry.target_text.includes(pattern.glyph)
      );
      const matching = rawMatching.filter(pattern.match);
      const internal = matching.filter(
        (entry) => morphPositionFor(entry, pattern.glyph) === "internal"
      ).length;
      const terminal = matching.filter(
        (entry) => morphPositionFor(entry, pattern.glyph) === "terminal"
      ).length;
      return {
        ...pattern,
        matching,
        rawCount: rawMatching.length,
        excluded: rawMatching.length - matching.length,
        count: matching.length,
        internal,
        terminal,
      };
    }).sort(
      (left, right) =>
        right.count - left.count ||
        MORPHEMES.findIndex((pattern) => pattern.id === left.id) -
          MORPHEMES.findIndex((pattern) => pattern.id === right.id)
    );
    const visibleStats = stats.filter(
      (pattern) => pattern.count > 0 || pattern.id === state.morpheme
    );
    const max = Math.max(1, ...visibleStats.map((pattern) => pattern.count));

    const section = document.createElement("section");
    section.className = "morphology-group";
    section.setAttribute("role", "group");
    const headingId = "morphology-group-frequency";
    const heading = appendBilingual(
      section,
      "p",
      "Frequency order",
      "依頻率排序",
      "morphology-group-title"
    );
    heading.id = headingId;
    section.setAttribute("aria-labelledby", headingId);

    visibleStats.forEach((pattern) => {
      const selected = pattern.id === state.morpheme;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `morphology-bar${selected ? " active" : ""}`;
      button.dataset.morph = pattern.id;
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(selected));
      button.setAttribute(
        "aria-label",
        `${pattern.glyph}, ${isZh() ? pattern.labelZh : pattern.labelEn}: ${
          pattern.count
        } ${isZh() ? "條符合詞" : "screened entries"}`
      );
      button.addEventListener("click", () => {
        state.morpheme = pattern.id;
        renderMorphology();
        setParams();
      });

      const glyph = document.createElement("span");
      glyph.className = "morphology-bar-glyph";
      glyph.lang = "zh-Hant";
      glyph.textContent = pattern.glyph;

      const body = document.createElement("span");
      body.className = "morphology-bar-body";
      const label = document.createElement("span");
      label.className = "morphology-bar-label";
      appendBilingual(
        label,
        "span",
        pattern.labelEn,
        pattern.labelZh,
        "morphology-bar-name"
      );
      appendBilingual(
        label,
        "span",
        pattern.roleEn,
        pattern.roleZh,
        "morphology-role"
      );
      const track = document.createElement("span");
      track.className = "morphology-bar-track";
      const fill = document.createElement("span");
      fill.className = "morphology-bar-fill";
      fill.style.width = `${(pattern.count / max) * 100}%`;
      track.append(fill);
      body.append(label, track);

      const metric = document.createElement("span");
      metric.className = "morphology-bar-metric tabular-nums";
      const count = document.createElement("strong");
      count.textContent = pattern.count.toLocaleString();
      const share = document.createElement("small");
      share.textContent = `${(
        (pattern.count / filtered.length) *
        100
      ).toFixed(1)}%`;
      metric.append(count, share);
      button.append(glyph, body, metric);
      section.append(button);
    });
    elements.morphologyBars.append(section);

    const selected =
      stats.find((pattern) => pattern.id === state.morpheme) ||
      stats.find((pattern) => pattern.count > 0) ||
      stats[0];

    const lead = document.createElement("div");
    lead.className = "morphology-detail-lead";
    const glyph = document.createElement("span");
    glyph.className = "morphology-detail-glyph";
    glyph.lang = "zh-Hant";
    glyph.textContent = selected.glyph;

    const copy = document.createElement("div");
    copy.className = "morphology-detail-copy";
    const role = appendBilingual(
      copy,
      "p",
      selected.roleEn,
      selected.roleZh,
      "morphology-detail-role"
    );
    const label = appendBilingual(
      copy,
      "h4",
      selected.labelEn,
      selected.labelZh,
      "morphology-detail-title"
    );
    const note = appendBilingual(
      copy,
      "p",
      selected.noteEn,
      selected.noteZh,
      "morphology-detail-note"
    );
    const total = document.createElement("p");
    total.className = "morphology-detail-total tabular-nums";
    const totalValue = document.createElement("strong");
    totalValue.textContent = selected.count.toLocaleString();
    const totalLabel = appendBilingual(
      total,
      "span",
      "screened entries",
      "個篩選後詞條"
    );
    total.prepend(totalValue);
    lead.append(glyph, copy, total);
    elements.morphologyDetail.append(lead);

    const position = document.createElement("div");
    position.className = "morphology-position";
    appendBilingual(
      position,
      "p",
      "Position in the Chinese term",
      "在中文術語中的位置",
      "morphology-position-title"
    );
    const positionTrack = document.createElement("div");
    positionTrack.className = "morphology-position-track";
    positionTrack.setAttribute("role", "img");
    positionTrack.setAttribute(
      "aria-label",
      `${selected.internal} internal, ${selected.terminal} terminal`
    );
    const internalBar = document.createElement("span");
    internalBar.className = "morphology-position-internal";
    internalBar.style.width = `${
      selected.count ? (selected.internal / selected.count) * 100 : 0
    }%`;
    const terminalBar = document.createElement("span");
    terminalBar.className = "morphology-position-terminal";
    terminalBar.style.width = `${
      selected.count ? (selected.terminal / selected.count) * 100 : 0
    }%`;
    positionTrack.append(internalBar, terminalBar);

    const positionLabels = document.createElement("div");
    positionLabels.className = "morphology-position-labels";
    const internalLabel = document.createElement("span");
    internalLabel.className = "morphology-position-label";
    const internalValue = document.createElement("strong");
    internalValue.textContent = selected.internal.toLocaleString();
    internalLabel.append(internalValue);
    appendBilingual(
      internalLabel,
      "span",
      "before or inside another morpheme",
      "置於其他語素前或詞內"
    );
    const terminalLabel = document.createElement("span");
    terminalLabel.className = "morphology-position-label";
    const terminalValue = document.createElement("strong");
    terminalValue.textContent = selected.terminal.toLocaleString();
    terminalLabel.append(terminalValue);
    appendBilingual(
      terminalLabel,
      "span",
      "ending a Chinese form",
      "位於中文形式末端"
    );
    positionLabels.append(internalLabel, terminalLabel);
    position.append(positionTrack, positionLabels);
    elements.morphologyDetail.append(position);

    const cue = document.createElement("div");
    cue.className = "morphology-cue";
    appendBilingual(
      cue,
      "span",
      "Common English cues",
      "常見英文提示",
      "morphology-cue-label"
    );
    const cueValue = document.createElement("strong");
    cueValue.textContent = isZh() ? selected.cueZh : selected.cueEn;
    cue.append(cueValue);
    elements.morphologyDetail.append(cue);

    const screening = document.createElement("div");
    screening.className = "morphology-screening";
    appendBilingual(
      screening,
      "p",
      "Context screening",
      "語境篩選",
      "morphology-screening-title"
    );
    const screeningMetrics = document.createElement("div");
    screeningMetrics.className = "morphology-screening-metrics";
    [
      [
        selected.rawCount,
        "character matches",
        "個字面符合",
      ],
      [
        selected.count,
        "retained",
        "個保留",
      ],
      [
        selected.excluded,
        "excluded",
        "個排除",
      ],
    ].forEach(([value, english, chinese], index) => {
      const metric = document.createElement("span");
      metric.className = `morphology-screening-metric${
        index === 2 && value ? " excluded" : ""
      }`;
      const number = document.createElement("strong");
      number.textContent = Number(value).toLocaleString();
      metric.append(number);
      appendBilingual(metric, "span", english, chinese);
      screeningMetrics.append(metric);
    });
    const rule = appendBilingual(
      screening,
      "p",
      selected.ruleEn,
      selected.ruleZh,
      "morphology-screening-rule"
    );
    screening.insertBefore(screeningMetrics, rule);
    elements.morphologyDetail.append(screening);

    const examples = document.createElement("div");
    examples.className = "morphology-examples";
    appendBilingual(
      examples,
      "p",
      "Source → target examples",
      "原文 → 譯文例子",
      "morphology-examples-title"
    );

    if (!selected.matching.length) {
      appendBilingual(
        examples,
        "p",
        "This pattern does not occur in the current filter. Choose another pattern above.",
        "目前的篩選結果沒有此模式，請選擇上方其他模式。",
        "morphology-no-matches"
      );
    } else {
      const cueMatches = selected.matching.filter((entry) =>
        selected.sourceTest.test(entry.source_text)
      );
      const ordered = [...cueMatches, ...selected.matching];
      const seen = new Set();
      const sample = ordered.filter((entry) => {
        const key = `${entry.source_text}|${entry.target_text}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 5);

      sample.forEach((entry) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "morphology-example";
        button.setAttribute(
          "aria-label",
          `${entry.source_text} → ${entry.target_text}`
        );
        const source = document.createElement("span");
        source.className = "morphology-example-source";
        source.textContent = entry.source_text;
        const target = document.createElement("strong");
        target.className = "morphology-example-target";
        target.lang = "zh-Hant";
        target.textContent = entry.target_text;
        const meta = document.createElement("span");
        meta.className = "morphology-example-meta";
        meta.textContent = `${shortLabelFor("category", entry.category)} · ${sourceCode(
          entry.source_file
        )}`;
        button.append(source, target, meta);
        button.addEventListener("click", () => {
          state.q = entry.source_text;
          state.page = 1;
          updateAll();
          document.querySelector(".data-panel")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
        examples.append(button);
      });
    }

    const filter = document.createElement("button");
    filter.type = "button";
    filter.className = "mini-button morphology-filter";
    filter.append(
      document.createTextNode(
        isZh()
          ? `只顯示含「${selected.glyph}」的詞條 →`
          : `Show entries containing “${selected.glyph}” →`
      )
    );
    filter.addEventListener("click", () => {
      state.q = selected.glyph;
      state.page = 1;
      updateAll();
      document.querySelector(".data-panel")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    examples.append(filter);
    elements.morphologyDetail.append(examples);
  }

  function sortEntries(data) {
    return [...data].sort((a, b) => {
      const sortValue = (entry) => {
        if (state.sort === "regional") {
          if (!entry.regional) return -1;
          return (
            Object.values(entry.regional.by_region || {}).filter(
              (rows) => rows?.length
            ).length * 10 +
            Number(entry.regional.has_region_difference)
          );
        }
        if (state.sort === "human_checked") {
          return Number(isHumanChecked(entry));
        }
        return entry[state.sort];
      };
      const left = sortValue(a);
      const right = sortValue(b);
      const result =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : compareText(left, right);
      return state.dir === "asc" ? result : -result;
    });
  }

  function renderRegionVariant(entry, region, output, buttons) {
    buttons.forEach((button) => {
      const selected = button.dataset.region === region;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
    });

    output.replaceChildren();
    const rows = entry.regional.variants.filter(
      (variant) => variant.regions[region]
    );
    if (!rows.length) {
      const none = document.createElement("span");
      none.className = "region-row-empty";
      none.textContent = isZh() ? "未標註此區形式" : "No regional form labeled";
      output.append(none);
      return;
    }

    rows.forEach((variant) => {
      const row = document.createElement("span");
      row.className = "region-variant-line";
      const form = document.createElement("strong");
      form.lang = variant.zh_hant ? "zh-Hant" : "zh-Hans";
      form.textContent = regionalVariantForm(variant);
      const role = document.createElement("small");
      role.textContent = regionalRoleLabel(variant, region);
      row.append(form, role);
      output.append(row);
    });
  }

  function setSourceLink(sourceLink, variant) {
    if (!sourceLink) return;
    sourceLink.textContent =
      variant.source_id || sourceCode(variant.source_file) || "source";
    sourceLink.href = variant.source_url || variant.url || "#";
    sourceLink.title = [
      variant.source_file,
      variant.source_id,
      variant.source_row ? `row ${variant.source_row}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  function renderSourceVariant(
    entry,
    index,
    output,
    buttons,
    sourceLink,
    variants
  ) {
    const variant = variants[index];
    if (!variant) return;
    setSourceLink(sourceLink, variant);

    buttons.forEach((button) => {
      const selected = Number(button.dataset.sourceIndex) === index;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
    });

    output.replaceChildren();
    const forms = String(variant.target_text)
      .split(/[；;]/)
      .map((form) => form.trim())
      .filter(Boolean);
    forms.forEach((text, formIndex) => {
      const row = document.createElement("span");
      row.className = "region-variant-line";
      const form = document.createElement("strong");
      form.lang = "zh-Hant";
      form.textContent = text;
      row.append(form);
      if (formIndex === 0) {
        const source = document.createElement("small");
        source.textContent = [
          sourceCode(variant.source_file),
          variant.source_id ? `ID ${variant.source_id}` : "",
          variant.source_row ? `row ${variant.source_row}` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        row.append(source);
      }
      row.title = variant.source_file || "";
      output.append(row);
    });
  }

  function createSourceVariantTabs(entry, sourceLink, primaryForms = []) {
    const primaryOtherForms =
      primaryForms.length > 1 ? primaryForms.slice(1) : [];
    const variants = [
      {
        target_text:
          primaryOtherForms.length > 0
            ? primaryOtherForms.join("；")
            : entry.target_text,
        source_file: entry.source_file,
        source_id: entry.source_id,
        source_row: entry.source_row,
        source_updated: entry.source_updated,
        source_url: entry.source_url,
      },
      ...(entry.source_variants || []),
    ];
    if (variants.length < 2 && primaryOtherForms.length === 0) return null;

    const widget = document.createElement("div");
    widget.className = "region-variant-widget source-variant-widget";
    const label = document.createElement("span");
    label.className = "region-variant-label";
    label.textContent = isZh() ? "其他譯法" : "Other translations";

    const tabs = document.createElement("div");
    tabs.className = "region-tabs source-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute(
      "aria-label",
      isZh()
        ? `${entry.source_text} 的其他譯法`
        : `Other translations for ${entry.source_text}`
    );

    const output = document.createElement("div");
    output.className = "region-variant-output";
    output.setAttribute("role", "tabpanel");

    const buttons = [];
    const codeCounts = {};
    variants.forEach((variant) => {
      const code = sourceCode(variant.source_file);
      codeCounts[code] = (codeCounts[code] || 0) + 1;
    });
    const seenCodes = {};
    variants.forEach((variant, index) => {
      const code = sourceCode(variant.source_file);
      seenCodes[code] = (seenCodes[code] || 0) + 1;
      const visibleCode =
        codeCounts[code] > 1 ? `${code}${seenCodes[code]}` : code;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.sourceIndex = String(index);
      button.className = "region-tab source-tab";
      button.textContent = visibleCode;
      button.title = [
        variant.source_file,
        variant.source_id,
        variant.source_row ? `row ${variant.source_row}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", "false");
      button.addEventListener("click", () =>
        renderSourceVariant(entry, index, output, buttons, sourceLink, variants)
      );
      buttons.push(button);
      tabs.append(button);
    });

    widget.append(label, tabs, output);
    renderSourceVariant(entry, 0, output, buttons, sourceLink, variants);
    return widget;
  }

  function createRegionTabs(entry, sourceLink) {
    const widget = document.createElement("div");
    widget.className = "region-variant-widget";
    const label = document.createElement("span");
    label.className = "region-variant-label";
    label.textContent = isZh() ? "地區譯法" : "Regional form";

    const tabs = document.createElement("div");
    tabs.className = "region-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute(
      "aria-label",
      isZh() ? `${entry.source_text} 的地區譯法` : `Regional forms for ${entry.source_text}`
    );

    const output = document.createElement("div");
    output.className = "region-variant-output";
    output.setAttribute("role", "tabpanel");
    output.textContent = isZh() ? "選擇地區" : "Select a region";

    const buttons = [];
    REGION_TAB_ORDER.forEach((region) => {
      const regionText = REGION_LABELS[region];
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.region = region;
      button.className = "region-tab";
      button.textContent = regionText.shortEn.toLowerCase();
      button.title = isZh() ? regionText.zh : regionText.en;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", "false");
      button.addEventListener("click", () => {
        renderRegionVariant(entry, region, output, buttons);
        const variant = entry.regional.variants.find(
          (row) => row.regions?.[region] && row.source_id
        );
        setSourceLink(
          sourceLink,
          variant || {
            source_id: "eS",
            source_file: entry.regional.source,
            source_url: entry.regional.url,
          }
        );
      });
      buttons.push(button);
      tabs.append(button);
    });

    widget.append(label, tabs, output);
    return widget;
  }

  function renderTable() {
    elements.tableBody.replaceChildren();
    document.querySelectorAll("#termTable th[data-sort]").forEach((th) => {
      if (th.dataset.sort === state.sort) {
        th.setAttribute(
          "aria-sort",
          state.dir === "asc" ? "ascending" : "descending"
        );
      } else {
        th.removeAttribute("aria-sort");
      }
    });

    if (!filtered.length) {
      elements.tableEmpty.hidden = false;
      elements.pageSummary.textContent = isZh() ? "0 組術語" : "0 terms";
      elements.pagination.replaceChildren();
      return;
    }
    elements.tableEmpty.hidden = true;

    const sorted = sortEntries(filtered);
    const maxPage = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    state.page = Math.min(state.page, maxPage);
    const start = (state.page - 1) * PAGE_SIZE;
    const rows = sorted.slice(start, start + PAGE_SIZE);

    rows.forEach((entry) => {
      const row = document.createElement("tr");
      const checked = isHumanChecked(entry);
      row.classList.toggle("human-checked-row", checked);

      const sourceIdCell = document.createElement("td");
      const sourceLink = document.createElement("a");
      sourceLink.className = "source-id-link";
      sourceLink.href = entry.source_url;
      sourceLink.target = "_blank";
      sourceLink.rel = "noreferrer";
      sourceLink.textContent = entry.source_id || entry.id;
      sourceIdCell.append(sourceLink);

      const sourceCell = document.createElement("td");
      sourceCell.textContent = entry.source_text;
      row.append(sourceCell);

      const targetCell = document.createElement("td");
      const targetCopy = document.createElement("span");
      targetCopy.className = "target-copy";
      const primaryForms = String(entry.target_text)
        .split(/[；;]/)
        .map((form) => form.trim())
        .filter(Boolean);
      const primaryForm = primaryForms[0] || entry.target_text;
      const formLine = document.createElement("span");
      formLine.className = "target-form";
      formLine.textContent = primaryForm;
      targetCopy.append(formLine);
      targetCell.append(targetCopy);
      if (entry.regional?.has_region_difference) {
        targetCell.append(createRegionTabs(entry, sourceLink));
      }
      if (entry.source_variants?.length || primaryForms.length > 1) {
        targetCell.append(
          createSourceVariantTabs(entry, sourceLink, primaryForms)
        );
      }
      row.append(targetCell);

      const categoryCell = document.createElement("td");
      const categoryTag = document.createElement("span");
      categoryTag.className = "domain-tag";
      categoryTag.style.borderColor = CATEGORY_COLORS[entry.category];
      categoryTag.textContent = shortLabelFor("category", entry.category);
      categoryCell.append(categoryTag);
      row.append(categoryCell);

      const formCell = document.createElement("td");
      const formTag = document.createElement("span");
      formTag.className = "form-tag";
      formTag.textContent = shortLabelFor("form", entry.translation_form);
      formCell.append(formTag);
      row.append(formCell);

      const checkedCell = document.createElement("td");
      const checkedTag = document.createElement("button");
      checkedTag.type = "button";
      checkedTag.className = `check-tag ${checked ? "yes" : "no"}`;
      checkedTag.setAttribute("aria-pressed", String(checked));
      checkedTag.setAttribute(
        "aria-label",
        checked
          ? isZh()
            ? `${entry.source_text} 已人工核對；點按可取消`
            : `${entry.source_text} is human-checked; click to undo`
          : isZh()
            ? `將 ${entry.source_text} 標記為已人工核對`
            : `Mark ${entry.source_text} as human-checked`
      );
      const dot = document.createElement("i");
      const mark = document.createElement("b");
      mark.className = "check-mark";
      mark.textContent = checked ? "✓" : "+";
      checkedTag.append(
        dot,
        mark,
        document.createTextNode(
          checked
            ? checkedLabel("yes")
            : isZh()
              ? "標記為已核對"
              : "Mark as checked"
        )
      );
      checkedTag.addEventListener("click", () => toggleHumanCheck(entry));
      checkedCell.append(checkedTag);
      row.append(checkedCell);

      row.append(sourceIdCell);

      elements.tableBody.append(row);
    });

    elements.pageSummary.textContent = isZh()
      ? `第 ${start + 1}–${Math.min(start + PAGE_SIZE, sorted.length)} 條，共 ${
          sorted.length
        } 條`
      : `Showing ${start + 1}–${Math.min(
          start + PAGE_SIZE,
          sorted.length
        )} of ${sorted.length}`;
    renderPagination(maxPage);
  }

  function renderPagination(maxPage) {
    elements.pagination.replaceChildren();
    const addButton = (label, page, disabled, active = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = disabled;
      button.classList.toggle("active", active);
      button.setAttribute("aria-label", `Page ${page}`);
      button.addEventListener("click", () => {
        state.page = page;
        updateAll();
        document.querySelector(".data-panel")?.scrollIntoView({ block: "start" });
      });
      elements.pagination.append(button);
    };

    addButton("←", Math.max(1, state.page - 1), state.page === 1);
    const pages = new Set([
      1,
      maxPage,
      state.page - 1,
      state.page,
      state.page + 1,
    ]);
    let previous = 0;
    [...pages]
      .filter((page) => page >= 1 && page <= maxPage)
      .sort((a, b) => a - b)
      .forEach((page) => {
        if (previous && page - previous > 1) {
          const ellipsis = document.createElement("span");
          ellipsis.textContent = "…";
          ellipsis.style.padding = "8px 4px";
          elements.pagination.append(ellipsis);
        }
        addButton(String(page), page, false, page === state.page);
        previous = page;
      });
    addButton("→", Math.min(maxPage, state.page + 1), state.page === maxPage);
  }

  function csvCell(value) {
    const text =
      value && typeof value === "object"
        ? JSON.stringify(value)
        : String(value ?? "");
    return `"${text.replaceAll('"', '""')}"`;
  }

  function exportCsv() {
    const fields = [
      "id",
      "source_text",
      "target_text",
      "source",
      "source_url",
      "category",
      "translation_form",
      "regional",
      "human_checked",
      "unit",
      "key_term",
      "source_id",
      "source_file",
      "source_row",
      "source_updated",
      "notes",
    ];
    const body = [
      fields.map(csvCell).join(","),
      ...sortEntries(filtered).map((entry) => {
        const exportEntry = {
          ...entry,
          human_checked: isHumanChecked(entry) ? "yes" : "no",
        };
        return fields.map((field) => csvCell(exportEntry[field])).join(",");
      }),
    ].join("\n");
    const blob = new Blob([`\ufeff${body}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "medterm-frontline-filtered.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function bindEvents() {
    elements.search.addEventListener("input", () => {
      state.q = elements.search.value;
      state.page = 1;
      updateAll();
    });
    elements.category.addEventListener("change", () => {
      state.category = elements.category.value;
      state.page = 1;
      updateAll();
    });
    elements.checked.addEventListener("change", () => {
      state.checked = elements.checked.value;
      state.page = 1;
      updateAll();
    });
    elements.form.addEventListener("change", () => {
      state.form = elements.form.value;
      state.page = 1;
      updateAll();
    });
    elements.region.addEventListener("change", () => {
      state.region = elements.region.value;
      state.page = 1;
      updateAll();
    });
    elements.vizTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.viz = tab.dataset.viz;
        updateAll();
      });
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const current = elements.vizTabs.indexOf(tab);
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const next =
          elements.vizTabs[
            (current + direction + elements.vizTabs.length) %
              elements.vizTabs.length
          ];
        state.viz = next.dataset.viz;
        updateAll();
        next.focus();
      });
    });
    elements.familyCount.addEventListener("input", () => {
      state.families = Number(elements.familyCount.value);
      elements.familyCountValue.value = String(state.families);
      renderNetwork();
      setParams();
    });
    elements.minWeight.addEventListener("input", () => {
      state.minWeight = Number(elements.minWeight.value);
      elements.minWeightValue.value = String(state.minWeight);
      renderNetwork();
      setParams();
    });
    elements.treeMetric.addEventListener("change", () => {
      state.treeMetric = elements.treeMetric.value;
      renderTreemap();
      setParams();
    });
    elements.resetNetwork.addEventListener("click", () => {
      networkPinned.clear();
      renderNetwork();
    });
    elements.reset.addEventListener("click", resetFilters);
    elements.clearEmpty.addEventListener("click", resetFilters);
    elements.copyView.addEventListener("click", async () => {
      const original = isZh() ? "複製目前檢視" : "Copy this view";
      try {
        await navigator.clipboard.writeText(window.location.href);
        const visible =
          elements.copyView.querySelector(isZh() ? ".lang-zh" : ".lang-en") ||
          elements.copyView;
        visible.textContent = isZh() ? "已複製連結" : "Link copied";
        window.setTimeout(() => {
          visible.textContent = original;
        }, 1400);
      } catch {
        window.prompt(original, window.location.href);
      }
    });
    elements.exportCsv.addEventListener("click", exportCsv);
    document.querySelectorAll("#termTable th[data-sort]").forEach((th) => {
      th.tabIndex = 0;
      const activate = () => {
        const field = th.dataset.sort;
        if (state.sort === field) {
          state.dir = state.dir === "asc" ? "desc" : "asc";
        } else {
          state.sort = field;
          state.dir = "asc";
        }
        state.page = 1;
        updateAll();
      };
      th.addEventListener("click", activate);
      th.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      });
    });
    document.addEventListener("interface-language-change", () => {
      syncControls();
      updateAll({ updateUrl: false });
    });

    let resizeTimer;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        renderNetwork();
        renderTreemap();
      }, 150);
    });
  }

  async function init() {
    try {
      if (window.MEDTERM_CORPUS) {
        payload = window.MEDTERM_CORPUS;
      } else {
        const response = await fetch("data/corpus.json", { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        payload = await response.json();
      }
      entries = payload.entries;
      elements.heroTotal.textContent = payload.meta.entry_count.toLocaleString();
      elements.heroSourceRows.textContent =
        payload.meta.source_rows.toLocaleString();
      elements.heroRegional.textContent =
        payload.meta.regional_variation_count.toLocaleString();
      elements.heroSourceVariants.textContent =
        payload.meta.source_variation_count.toLocaleString();
      orderCategoriesByFrequency();
      bindEvents();
      updateAll();
    } catch (error) {
      console.error(error);
      elements.resultSummary.textContent =
        "Could not load data/corpus.json. Serve this folder through a local web server.";
      elements.tableEmpty.hidden = false;
      elements.tableEmpty.querySelector(".lang-en").textContent =
        "The corpus could not be loaded. Run a local web server and reload.";
      elements.tableEmpty.querySelector(".lang-zh").textContent =
        "無法載入語料。請啟動本地網頁伺服器後重新載入。";
    }
  }

  init();
})();
