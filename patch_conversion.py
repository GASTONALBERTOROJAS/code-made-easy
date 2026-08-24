import re
import sys

file_path = "src/routes/conversion.tsx"

with open(file_path, "r", encoding="utf-8") as f:
    content = f.read()

# Add recharts imports
if 'from "recharts"' not in content:
    recharts_import = 'import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis, PieChart, Pie, Cell } from "recharts";\n'
    # insert after lucide-react
    content = re.sub(r'(from "lucide-react";)', r'\1\n' + recharts_import, content)

# Add lucide icons if missing (ShieldAlert, Euro, Target)
if "ShieldAlert" not in content:
    content = content.replace("Activity,", "Activity, ShieldAlert, Euro, Target,")

# Now let's extract the block to replace
start_marker = '{/* TAB 1: DASHBOARD PANEL */}'
# The end of the block we want to replace is right before {/* Main Log Card */}
end_marker = '{/* Main Log Card */}'

if start_marker not in content or end_marker not in content:
    print("Markers not found!")
    sys.exit(1)

# Find positions
start_idx = content.find(start_marker)
end_idx = content.find(end_marker)

# Replacement block
replacement = """{/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {(() => {
            // Projects with 32-week limit calculation – with real lat/lng for Leaflet
            const projectsTimeData = [
              { name: "Parque Eólico Vientos del Sur", weeks: 38, location: "Patagonia, Argentina", lat: -51.0, lng: -69.5, sections: 45, model: "SG-145 120m", steelProvider: "ArcelorMittal" },
              { name: "Ampliación Norte", weeks: 26, location: "Zaragoza, España", lat: 41.65, lng: -0.88, sections: 24, model: "V150 110m", steelProvider: "NLMK" },
              { name: "Renovación Costa Este", weeks: 15, location: "Texas, EE.UU.", lat: 31.5, lng: -99.0, sections: 36, model: "GE-137 90m", steelProvider: "ThyssenKrupp" }
            ];
            const delayedProjects = projectsTimeData.filter(p => p.weeks < 32).length;

            const handleTriggerAcceleration = (projName: string) => {
              if (triggeredAccelerations.includes(projName)) return;
              setTriggeredAccelerations([...triggeredAccelerations, projName]);
            };

            const priceTrendData = [
              { month: "Ene", cost: 35000, target: 34000 },
              { month: "Feb", cost: 35200, target: 34000 },
              { month: "Mar", cost: 34800, target: 34000 },
              { month: "Abr", cost: 34500, target: 34000 },
              { month: "May", cost: 36000, target: 34000 },
              { month: "Jun", cost: 35800, target: 34000 },
            ];
            
            const budgetData = [
              { name: 'Bridas', value: 15, color: '#10b981' },
              { name: 'Internos', value: 25, color: '#8b5cf6' },
              { name: 'Mano de Obra', value: 40, color: '#3b82f6' },
              { name: 'Logística', value: 20, color: '#f59e0b' },
            ];

            return (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* Notification toast if any fast track acceleration is active */}
                {triggeredAccelerations.length > 0 && (
                  <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs rounded-xl flex items-center justify-between animate-fadeIn">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>¡Aceleración Iniciada! ({triggeredAccelerations.join(", ")})</span>
                    </div>
                    <Button 
                      variant="ghost" 
                      onClick={() => setTriggeredAccelerations([])} 
                      className="h-6 px-2 text-[10px] text-emerald-400 hover:bg-emerald-500/10 rounded"
                    >
                      Cerrar
                    </Button>
                  </div>
                )}

                {/* ROW 1: KPIs CONVERSIÓN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity" style={{ background: '#3b82f6', filter: 'blur(20px)' }} />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("conversion.totalRequested")}</p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">{totalRfqsCount}</p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-blue-500">
                          <ArrowUpRight className="h-3.5 w-3.5" /> 100% Volumen
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-blue-500/10">
                        <FileText className="h-6 w-6 text-blue-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity" style={{ background: '#10b981', filter: 'blur(20px)' }} />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("conversion.dash.kpi.rfqRate")}</p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">{answeredPct}%</p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-emerald-500">
                          {answeredRfqsCount} / {totalRfqsCount} Respuestas
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-emerald-500/10">
                        <Activity className="h-6 w-6 text-emerald-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity" style={{ background: '#ef4444', filter: 'blur(20px)' }} />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">Plazos (Regla 32 sem)</p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">{delayedProjects}</p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-rose-500">
                          <AlertTriangle className="h-3.5 w-3.5" /> En Riesgo Crítico
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-rose-500/10">
                        <Clock className="h-6 w-6 text-rose-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity" style={{ background: '#8b5cf6', filter: 'blur(20px)' }} />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">Torreros Activos</p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">{activeManufacturersCount}</p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-purple-500">
                          de {totalManufacturersCount} calificados
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-purple-500/10">
                        <Factory className="h-6 w-6 text-purple-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>
                </div>

                {/* ROW 2: ACTION CENTER & LEAD TIMES */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Action Center */}
                  <Card className="lg:col-span-1 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="h-5 w-5 text-rose-500" />
                        <CardTitle className="text-base font-bold">Action Center</CardTitle>
                      </div>
                      <CardDescription>Prioridades de Conversión</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 flex-1 overflow-y-auto">
                      <div className="divide-y divide-border/50">
                        <div className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group">
                          <div className="flex justify-between items-start mb-1">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              Atención
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Hace 2h</span>
                          </div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-amber-500 transition-colors">{pendingRfqsCount} RFQs Pendientes de Respuesta</p>
                          <p className="text-xs text-muted-foreground mt-1">Torreros con retraso en la entrega de cotizaciones.</p>
                        </div>
                        
                        <div className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group">
                          <div className="flex justify-between items-start mb-1">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                              Riesgo
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> Hace 5h</span>
                          </div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">Renovación Costa Este</p>
                          <p className="text-xs text-muted-foreground mt-1">Límite de 32 semanas superado. Se requiere aceleración urgente.</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Lead Time Radar */}
                  <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        Radar de Plazos (32 Semanas)
                      </CardTitle>
                      <CardDescription>Monitoreo de proyectos vs. la ventana de tiempo mínima.</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                      {projectsTimeData.map(proj => {
                        const isDelayed = proj.weeks < 32;
                        const pctValue = Math.min((proj.weeks / 50) * 100, 100);

                        return (
                          <div key={proj.name} className="space-y-1.5 relative">
                            <div className="flex justify-between items-center text-xs">
                              <span className="font-semibold text-foreground">{proj.name}</span>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                  isDelayed ? "bg-red-500/10 text-red-400" : "bg-emerald-500/10 text-emerald-400"
                                }`}>
                                  {proj.weeks} semanas restantes
                                </span>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-3.5 bg-muted rounded-full overflow-hidden relative">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isDelayed ? "bg-rose-500" : "bg-emerald-500"
                                  }`}
                                  style={{ width: `${pctValue}%` }}
                                />
                                <div 
                                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-rose-600 z-10" 
                                  style={{ left: `${(32 / 50) * 100}%` }} 
                                  title="Límite 32 semanas"
                                />
                              </div>

                              {isDelayed && (
                                <Button
                                  size="sm"
                                  variant={triggeredAccelerations.includes(proj.name) ? "secondary" : "destructive"}
                                  onClick={() => handleTriggerAcceleration(proj.name)}
                                  disabled={triggeredAccelerations.includes(proj.name)}
                                  className="h-7 text-[10px] font-semibold px-3 rounded-md transition-all duration-200"
                                >
                                  {triggeredAccelerations.includes(proj.name) ? "Acelerando..." : "Fast-Track"}
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                </div>

                {/* ROW 3: MAPA GEOESPACIAL Y GRÁFICOS DE CONVERSIÓN */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Evolución de Costos de Conversión */}
                  <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold">Evolución Costo de Conversión Promedio</CardTitle>
                      <CardDescription>Tendencia histórica del costo de fabricación vs objetivo</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-6">
                      <div className="h-[250px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={priceTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <defs>
                              <linearGradient id="colorConv" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} dy={10} />
                            <YAxis domain={['auto', 'auto']} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(val) => `€${val/1000}k`} />
                            <RechartsTooltip 
                              contentStyle={{ borderRadius: '12px', border: '1px solid hsl(var(--border))', backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}
                            />
                            <Area type="monotone" dataKey="cost" name="Costo Conv." stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorConv)" />
                            <Area type="monotone" dataKey="target" name="Target" stroke="#10b981" strokeWidth={2} strokeDasharray="5 5" fill="none" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Distribución del Gasto de Conversión */}
                  <Card className="lg:col-span-1 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold">Desglose de Conversión</CardTitle>
                      <CardDescription>Costo relativo promedio por torre</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col items-center justify-center pt-6">
                      <div className="h-[200px] w-full relative">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={budgetData}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={85}
                              paddingAngle={5}
                              dataKey="value"
                              stroke="none"
                            >
                              {budgetData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <RechartsTooltip 
                              contentStyle={{ borderRadius: '8px', border: 'none', backgroundColor: 'hsl(var(--card))' }}
                              formatter={(val: number) => [`${val}%`, 'Porcentaje']}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-2xl font-black">€35k</span>
                          <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">Avg</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 w-full mt-4">
                        {budgetData.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="text-xs font-medium">{item.name}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* ROW 4: MAPA LOGÍSTICO Y ACCIONES */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Mapa */}
                  <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm overflow-hidden">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <div className="flex justify-between items-center">
                        <div>
                          <CardTitle className="text-base font-bold flex items-center gap-2">
                            <Globe className="h-5 w-5 text-primary" />
                            Mapa de Proyectos de Conversión
                          </CardTitle>
                          <CardDescription>Seguimiento satelital y ubicación de torreros.</CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="h-[350px] w-full">
                        <Suspense fallback={
                          <div className="h-full w-full flex flex-col items-center justify-center bg-muted/20 gap-4 text-muted-foreground">
                            <Globe className="h-6 w-6 animate-spin text-primary" />
                            <p className="text-sm">Cargando mapa...</p>
                          </div>
                        }>
                          <ProjectMap projects={projectsTimeData} height="350px" />
                        </Suspense>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Acciones Rápidas */}
                  <Card className="bg-white/5 border-white/10 flex flex-col justify-between rounded-2xl border-border/50 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        {t("conversion.dash.actions.title")}
                      </CardTitle>
                      <CardDescription>Accesos directos rápidos</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1 flex flex-col justify-center p-6">
                      <Button 
                        onClick={() => setIsCreatingRfq(true)}
                        className="w-full flex items-center justify-between h-12 bg-primary hover:bg-primary/90 text-white rounded-xl transition duration-200"
                      >
                        <span className="font-semibold text-sm">{t("conversion.dash.actions.createRfq")}</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={() => handleTabChange("manufacturers")}
                        className="w-full flex items-center justify-between h-12 border-white/10 hover:bg-white/5 text-foreground rounded-xl transition duration-200"
                      >
                        <span className="font-semibold text-sm">{t("conversion.dash.actions.registerSupplier")}</span>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          })()}
        </TabsContent>
        
        {/* Main Log Card */}"""

content = content[:start_idx] + replacement + content[end_idx + len(end_marker):]

with open(file_path, "w", encoding="utf-8") as f:
    f.write(content)

print("Replaced dashboard panel successfully.")
