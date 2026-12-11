(function () {
  "use strict";

  const corpus = window.MEDTERM_CORPUS;
  if (!corpus) return;

  const categoryCounts = corpus.meta.category_counts || {};
  const formCounts = corpus.meta.translation_form_counts || {};
  const categoryTargets = {
    medical_treatment: "countTreatment",
    combat_casualty: "countCombat",
    critical_care: "countCritical",
    cbrn_exposure: "countCbrn",
    environmental_injury: "countEnvironment",
    infectious_disease: "countInfectious",
    psych_rehab: "countPsych",
  };
  const formTargets = {
    single_equivalent: "countSingle",
    synonym_set: "countSynonym",
    eponym_retained: "countEponym",
    hybrid_notation: "countHybrid",
  };

  Object.entries(categoryTargets).forEach(([category, id]) => {
    const node = document.getElementById(id);
    if (node) node.textContent = `${categoryCounts[category] || 0} entries`;
  });
  Object.entries(formTargets).forEach(([form, id]) => {
    const node = document.getElementById(id);
    if (node) node.textContent = (formCounts[form] || 0).toLocaleString();
  });

  const regional = String(corpus.meta.regional_variation_count || 0);
  ["countRegional", "countRegionalZh"].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.textContent = regional;
  });

  const sourceVariants = String(corpus.meta.source_variation_count || 0);
  ["countSourceVariants", "countSourceVariantsZh"].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.textContent = sourceVariants;
  });
})();
