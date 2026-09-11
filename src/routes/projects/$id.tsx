import { createFileRoute, Link } from "@tanstack/react-router";
import { getGlobalProjectDetails } from "@/functions/global-projects";
import { PageShell } from "@/components/page-shell";
import { ArrowLeft, Box, CheckCircle2, ChevronRight, Circle, FileText, Factory, Globe, MapPin, Truck, Wind } from "lucide-react";
import { COUNTRY_NAMES } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/projects/$id")({
  loader: ({ params }) => getGlobalProjectDetails({ data: params.id }),
  component: GlobalProjectDetailsPage,
});

function GlobalProjectDetailsPage() {
  const project = Route.useLoaderData();
  const { t } = useI18n();

  if (!project) {
    return (
      <PageShell
        title={t("global.projects.notfound.title" as any)}
        subtitle={t("global.projects.notfound.desc" as any)}
      >
        <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
          <p>{t("global.projects.notfound.body" as any)}</p>
          <Link to="/projects" className="text-primary hover:underline">{t("global.projects.back" as any)}</Link>
        </div>
      </PageShell>
    );
  }

  const sortedMilestones = [...project.milestones].sort((a, b) => (a.msIndex || 0) - (b.msIndex || 0));

  return (
    <PageShell
      title={project.name}
      subtitle="Dashboard Ejecutivo de Proyecto"
    >
      <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full h-full pb-10">
        
        {/* Navigation & Header Tags */}
        <div className="flex flex-col gap-4">
          <Link 
            to="/projects" 
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("global.projects.back" as any)}
          </Link>
          
          <div className="flex flex-wrap items-center gap-3">
            <Badge label="Offer ID" value={project.offerId} />
            <Badge label="Project Key" value={project.projectKey} />
            <Badge label="Project ID" value={project.projectId} />
            
            <div className="ml-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-bold text-primary tracking-wide">{t("global.projects.status" as any)} {project.status}</span>
            </div>
          </div>
        </div>

        {/* Key Metrics Row */}
        <div className="bg-card border border-border shadow-sm rounded-xl p-6 flex flex-wrap gap-8 items-center justify-between">
          <Metric icon={MapPin} label={t("global.projects.dest" as any)} value={COUNTRY_NAMES[project.country] || project.country} />
          <div className="w-px h-10 bg-border hidden md:block" />
          <Metric 
            icon={Wind} 
            label={t("global.projects.tower" as any)} 
            value={project.towerModels?.length > 1 ? `${project.towerModels.length} ${t("global.projects.models" as any)}` : project.fullTower} 
          />
          <div className="w-px h-10 bg-border hidden md:block" />
          <Metric icon={Factory} label={t("global.projects.mfr" as any)} value={project.towerManufacturer} />
          <div className="w-px h-10 bg-border hidden md:block" />
          <Metric icon={Globe} label={t("global.projects.mfrRegion" as any)} value={project.towerManufacturerCountry} />
          <div className="w-px h-10 bg-border hidden md:block" />
          <Metric icon={Box} label={t("global.projects.wtg" as any)} value={`${project.wtgTotal}x`} highlight />
          {/* Domestic / Export Classification */}
          {(project as any).domesticExportClassification && (project as any).domesticExportClassification !== 'Unknown' && (
            <>
              <div className="w-px h-10 bg-border hidden md:block" />
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Market Classification</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide border ${
                  (project as any).marketType === 'domestic'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}>
                  <span className={`w-2 h-2 rounded-full inline-block ${
                    (project as any).marketType === 'domestic' ? 'bg-emerald-500' : 'bg-blue-500'
                  }`} />
                  {(project as any).domesticExportClassification}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  Factory: {(project as any).towerFactoryCountry} · Installation: {(project as any).projectInstallationCountry}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mt-2">
          
          {/* Left Column */}
          <div className="lg:col-span-1 flex flex-col gap-6">
            
            {/* Tower Models Breakdown (if available) */}
            {project.towerModels && project.towerModels.length > 0 && (
              <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">
                  {t("global.projects.breakdown" as any)}
                </h3>
                <div className="flex flex-col gap-3">
                  {project.towerModels.map((tm: any, i: number) => (
                    <div key={i} className="flex flex-col gap-1">
                      <span className="text-xs font-mono font-medium text-foreground">{tm.name}</span>
                      <span className="text-[11px] font-semibold text-muted-foreground">{tm.count} WTGs</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-6">{t("global.projects.timeline" as any)}</h3>
              <div className="flex flex-col gap-6 relative">
                
                {/* Timeline Line */}
                <div className="absolute left-[11px] top-2 bottom-2 w-px bg-border" />
                
                <TimelineItem 
                  title={t("global.projects.timeline.oi" as any)} 
                  date={formatDate(project.orderIntakeDate)} 
                  done={!!project.orderIntakeDate}
                  durationToNext={getWeeksDiff(project.orderIntakeDate, project.acInstallationStart)} 
                />
                <TimelineItem 
                  title={t("global.projects.timeline.ac" as any)} 
                  date={formatDate(project.acInstallationStart)} 
                  done={!!project.acInstallationStart} 
                  durationToNext={getWeeksDiff(project.acInstallationStart, 
                    (project.instHybridTower || (project.towerModels?.some((t: any) => t.name.includes("TCS")) || project.fullTower.includes("TCS"))) 
                      ? project.instHybridTower 
                      : project.installationStartDate
                  )}
                />
                
                {/* Render Hybrid Tower step only if it's a TCS tower or has a date */}
                {(!!project.instHybridTower || project.towerModels?.some((t: any) => t.name.includes("TCS")) || project.fullTower.includes("TCS")) && (
                  <TimelineItem 
                    title={t("global.projects.timeline.ht" as any)} 
                    date={formatDate(project.instHybridTower)} 
                    done={!!project.instHybridTower} 
                    durationToNext={getWeeksDiff(project.instHybridTower, project.installationStartDate)}
                  />
                )}

                <TimelineItem 
                  title={t("global.projects.timeline.wtg" as any)} 
                  date={formatDate(project.installationStartDate)} 
                  done={!!project.installationStartDate} 
                  durationToNext={getWeeksDiff(project.installationStartDate, project.substComplDate)}
                />
                <TimelineItem 
                  title={t("global.projects.timeline.sc" as any)} 
                  date={formatDate(project.substComplDate)} 
                  done={!!project.substComplDate} 
                  isLast 
                />
              </div>
            </div>
          </div>

          {/* Right Column - Exworks Deliveries */}
          <div className="lg:col-span-3">
            <div className="bg-card border border-border rounded-xl p-6 shadow-sm h-full flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <Truck className="h-5 w-5 text-muted-foreground" />
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t("global.projects.exworks" as any)}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-1 rounded">
                    {t("global.projects.code" as any)} 04_3_0
                  </span>
                  <span className="text-xs font-medium bg-muted/50 px-2 py-1 rounded text-muted-foreground">
                    {sortedMilestones.length} WTGs
                  </span>
                </div>
              </div>
              
              <div className="flex-1 overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 border-b border-border text-left">
                    <tr>
                      <th className="px-5 py-3 font-semibold text-muted-foreground text-xs uppercase w-16">#</th>
                      <th className="px-5 py-3 font-semibold text-muted-foreground text-xs uppercase">{t("global.projects.index" as any)}</th>
                      <th className="px-5 py-3 font-semibold text-muted-foreground text-xs uppercase">{t("global.projects.phase" as any)}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sortedMilestones.map((ms: any, i: number) => (
                      <tr key={i} className="hover:bg-muted/5 transition-colors group">
                        <td className="px-5 py-3 font-mono text-muted-foreground/50 text-xs">
                          {(i + 1).toString().padStart(2, '0')}
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-mono font-medium text-foreground bg-background border border-border px-2 py-0.5 rounded shadow-sm">
                            {ms.msIndex || '-'}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                            <span className="font-medium text-foreground">{ms.milestoneName}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {sortedMilestones.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-5 py-12 text-center text-muted-foreground flex flex-col items-center gap-2">
                          <Box className="h-8 w-8 opacity-20" />
                          <p>{t("global.projects.nodata" as any)}</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

        </div>

      </div>
    </PageShell>
  );
}

// UI Components

function Badge({ label, value }: { label: string, value: string }) {
  if (!value || value === '-') return null;
  return (
    <div className="flex items-center text-xs border border-border rounded-md overflow-hidden shadow-sm">
      <div className="bg-muted px-2 py-1 font-medium text-muted-foreground border-r border-border">
        {label}
      </div>
      <div className="bg-card px-2.5 py-1 font-mono font-semibold text-foreground">
        {value}
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value, subvalue, highlight }: { icon: any, label: string, value: string, subvalue?: string, highlight?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-4 w-4 opacity-70" />
        <span className="text-[11px] uppercase tracking-wider font-semibold">{label}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className={`text-lg font-bold ${highlight ? 'text-primary' : 'text-foreground'}`}>
          {value || '-'}
        </span>
        {subvalue && subvalue !== '-' && (
          <span className="text-xs text-muted-foreground font-medium">({subvalue})</span>
        )}
      </div>
    </div>
  );
}

function TimelineItem({ title, date, done, isLast, durationToNext }: { title: string, date: string, done: boolean, isLast?: boolean, durationToNext?: number }) {
  const { t } = useI18n();
  return (
    <div className="flex items-start gap-4 relative z-10">
      <div className={`mt-0.5 flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center bg-card
        ${done ? 'border-primary text-primary' : 'border-muted text-muted-foreground'}`}
      >
        {done ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-2 w-2 fill-current" />}
      </div>
      <div className="flex flex-col gap-0.5 pb-2 w-full">
        <span className={`text-sm font-semibold ${done ? 'text-foreground' : 'text-muted-foreground'}`}>
          {title}
        </span>
        <span className="text-xs font-mono text-muted-foreground">{date}</span>
        
        {durationToNext !== undefined && (
          <div className="mt-3 mb-2 flex items-center gap-2 text-[10px] font-bold text-muted-foreground/80">
            <div className="w-1 h-1 rounded-full bg-border" />
            <div className="bg-muted/40 px-2 py-0.5 rounded border border-border/50">
              {durationToNext} {durationToNext === 1 ? t("global.projects.week" as any) : t("global.projects.weeks" as any)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "TBD";
  return new Date(dateStr).toLocaleDateString();
}

function getWeeksDiff(d1: string | null, d2: string | null) {
  if (!d1 || !d2) return undefined;
  const date1 = new Date(d1);
  const date2 = new Date(d2);
  if (isNaN(date1.getTime()) || isNaN(date2.getTime())) return undefined;
  
  const diffTime = date2.getTime() - date1.getTime();
  if (diffTime < 0) return undefined; // Only show positive gaps
  
  const diffWeeks = Math.round(diffTime / (1000 * 60 * 60 * 24 * 7));
  return diffWeeks;
}
