const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// Replace imports
content = content.replace(
  `import { \n  MOCK_ALLOCATION_RULES, \n  MOCK_MANUFACTURERS, \n  MOCK_CONTRACTS, \n  COUNTRY_NAMES,\n  type AllocationRule\n} from "@/lib/mock-data/steel-data";`,
  `import { COUNTRY_NAMES, type AllocationRule } from "@/lib/mock-data/steel-data";\nimport { getTowerManufacturers } from "@/functions/projects";\nimport { getContracts } from "@/functions/steel-contracts";`
);

// Add loader
const loaderCode = `export const Route = createFileRoute("/steel/rules")({
  loader: async () => {
    const [manufacturers, contracts] = await Promise.all([
      getTowerManufacturers(),
      getContracts()
    ]);
    return { manufacturers, contracts };
  },
  component: RulesPage,
});`;

content = content.replace(
  `export const Route = createFileRoute("/steel/rules")({\n  component: RulesPage,\n});`,
  loaderCode
);

// Replace component beginning
const compStart = `function RulesPage() {
  const { t } = useI18n();
  // Ensure every manufacturer has a rule object so they can be configured individually
  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return MOCK_MANUFACTURERS.map(m => {
      const existing = MOCK_ALLOCATION_RULES.find(r => r.towerManufacturerId === m.id);
      return existing || { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds: [] };
    });
  });`;

const newCompStart = `function RulesPage() {
  const { t } = useI18n();
  const { manufacturers, contracts } = Route.useLoaderData();
  
  // Note: Since we don't have an allocation_rules table yet, we store state locally.
  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      return { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds: [] };
    });
  });`;

content = content.replace(compStart, newCompStart);

// Replace MOCK_MANUFACTURERS with manufacturers
content = content.replace(/MOCK_MANUFACTURERS/g, 'manufacturers');

// Replace MOCK_CONTRACTS with contracts
content = content.replace(/MOCK_CONTRACTS/g, 'contracts');

fs.writeFileSync('src/routes/steel/rules.tsx', content);
