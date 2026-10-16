import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface SupplyStatusBadgeProps {
  status: string | null;
}

export function SupplyStatusBadge({ status }: SupplyStatusBadgeProps) {
  const { t } = useI18n();
  if (!status) return null;

  if (status === "Cubierto" || status === "Covered") {
    return (
      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1.5 flex items-center w-fit text-[11px] px-2 py-0.5">
        <CheckCircle2 className="w-3 h-3" />
        {t("conversion.badge.covered")}
      </Badge>
    );
  }

  if (status === "En progreso" || status === "In Progress") {
    return (
      <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1.5 flex items-center w-fit text-[11px] px-2 py-0.5">
        <AlertCircle className="w-3 h-3" />
        {t("conversion.badge.risk")}
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200 gap-1.5 flex items-center w-fit text-[11px] px-2 py-0.5">
      <XCircle className="w-3 h-3" />
      {t("conversion.badge.unassigned")}
    </Badge>
  );
}
