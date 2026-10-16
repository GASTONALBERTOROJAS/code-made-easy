import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Scale, Euro, Building, Plane, TrendingDown } from "lucide-react";

export const Route = createFileRoute("/steel/comparison")({
  component: ComparisonGlobalVsAsia,
});

function ComparisonGlobalVsAsia() {
  const globalPrice = 2319.78;
  const asiaPrice = 2213.53;
  const deltaAmount = globalPrice - asiaPrice;
  const deltaPercentage = (deltaAmount / asiaPrice) * 100;

  return (
    <PageShell 
      title="Market Comparison: Global vs Asia" 
      subtitle="Cost evaluation for tower model TS138-00"
    >
      <div className="flex flex-col lg:flex-row gap-6 mb-6">
        
        {/* Global Card */}
        <Card className="flex-1 p-6 border-border shadow-[var(--shadow-sm)] relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Euro className="h-24 w-24" />
          </div>
          <div className="relative z-10">
            <h3 className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider mb-6 flex items-center gap-2">
              <Building className="h-4 w-4" /> Global Option (Europe)
            </h3>
            
            <div className="space-y-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Supplier</p>
                <p className="font-medium text-[15px]">Ilsenburger (DE)</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-muted-foreground">Base Price</p>
                  <p className="font-medium">50.00 €/t</p>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground">Logistics</p>
                  <p className="font-medium">2.00 €/t</p>
                </div>
              </div>

              <div>
                <p className="text-[12px] text-muted-foreground">Total Surcharges</p>
                <p className="font-medium">735.75 €/t</p>
              </div>

              <div className="pt-4 border-t border-border mt-4">
                <p className="text-[13px] text-muted-foreground mb-1">Final Cost per Tower</p>
                <p className="text-3xl font-bold text-foreground">
                  {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(globalPrice)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">Lead Time: 20 days</p>
              </div>
            </div>
          </div>
        </Card>

        {/* VS Indicator */}
        <div className="flex items-center justify-center lg:px-4">
          <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center border border-border shadow-sm">
            <Scale className="h-5 w-5 text-muted-foreground" />
          </div>
        </div>

        {/* Asia Card */}
        <Card className="flex-1 p-6 border-primary/40 bg-primary/5 shadow-[var(--shadow-sm)] relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
            <Plane className="h-24 w-24" />
          </div>
          <div className="relative z-10">
            <div className="flex justify-between items-start mb-6">
              <h3 className="text-[12px] font-medium text-primary uppercase tracking-wider flex items-center gap-2">
                <Building className="h-4 w-4" /> Asia Option
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-success text-white uppercase">
                Recommended
              </span>
            </div>
            
            <div className="space-y-4">
              <div>
                <p className="text-[12px] text-muted-foreground">Supplier</p>
                <p className="font-medium text-[15px]">Shanghai Steel (CN)</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[12px] text-muted-foreground">Base Price (Converted)</p>
                  <p className="font-medium">41.40 €/t <span className="text-[10px] text-muted-foreground font-normal">($45 USD)</span></p>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground">Logistics</p>
                  <p className="font-medium">1.50 €/t</p>
                </div>
              </div>

              <div>
                <p className="text-[12px] text-muted-foreground">Total Surcharges</p>
                <p className="font-medium">710.00 €/t</p>
              </div>

              <div className="pt-4 border-t border-border mt-4">
                <p className="text-[13px] text-muted-foreground mb-1">Final Cost per Tower</p>
                <p className="text-3xl font-bold text-success">
                  {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(asiaPrice)}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">Lead Time: 45 days</p>
              </div>
            </div>
          </div>
        </Card>

      </div>

      {/* Conclusion */}
      <Card className="p-6 border-border shadow-[var(--shadow-sm)] flex items-center justify-between">
        <div>
          <h4 className="text-[15px] font-semibold flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-success" /> Analysis Conclusion
          </h4>
          <p className="text-[13px] text-muted-foreground mt-2 max-w-2xl">
            The <strong>Asia</strong> option is <strong>{deltaPercentage.toFixed(1)}% more cost-effective</strong> (savings of {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(deltaAmount)} per tower). 
            However, the <strong>Lead Time is 25 days longer</strong>. Recommended if the project delivery schedule allows.
          </p>
        </div>
      </Card>

    </PageShell>
  );
}
