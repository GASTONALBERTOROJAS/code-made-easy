import { Construction } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { useI18n } from "@/lib/i18n";

export function PlaceholderPage({ titleKey }: { titleKey: Parameters<ReturnType<typeof useI18n>["t"]>[0] }) {
  const { t } = useI18n();
  return (
    <PageShell title={t(titleKey)} subtitle={t("page.placeholder.sub")}>
      <Card className="p-12 border-dashed border-border bg-card rounded-xl flex flex-col items-center justify-center text-center">
        <div className="h-14 w-14 rounded-full bg-primary-tint flex items-center justify-center mb-4">
          <Construction className="h-7 w-7 text-primary" strokeWidth={1.5} />
        </div>
        <h2 className="text-[18px] font-medium text-foreground">{t(titleKey)}</h2>
        <p className="text-[13px] text-muted-foreground mt-1 max-w-md">{t("page.placeholder.sub")}</p>
      </Card>
    </PageShell>
  );
}