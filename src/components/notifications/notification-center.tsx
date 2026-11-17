import { X, Check, CheckCircle2, AlertCircle, Info, BellRing, ExternalLink } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { useRole } from "@/lib/role";
import { Button } from "@/components/ui/button";

export function NotificationCenter({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { currentUser } = useRole();
  const navigate = useNavigate();

  if (!isOpen) return null;

  const handleOpenProject = (notifId: string, projectKey?: string) => {
    markAsRead(notifId);
    onClose();
    if (projectKey) {
      void navigate({
        to: "/awarding",
        search: { project: projectKey, tab: "comments" } as Record<string, string>,
      });
    }
  };

  return (
    <div className="absolute right-0 top-12 z-50 w-[390px] rounded-xl border border-border bg-card shadow-lg flex flex-col max-h-[85vh] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border p-4 bg-muted/20">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-primary" />
            <h3 className="font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                {unreadCount} new
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {currentUser.name} · {currentUser.roleTitle}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-[12px] text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
            >
              <Check className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
          <button onClick={onClose} className="rounded-full p-1 hover:bg-muted text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <CheckCircle2 className="h-10 w-10 mb-3 opacity-20" />
            <p className="text-sm font-medium">You're all caught up!</p>
            <p className="text-xs mt-1">No new mentions or alerts for {currentUser.name}.</p>
          </div>
        ) : (
          notifications.map((notif) => {
            const isCritical = notif.severity === "CRITICAL";
            const isHigh = notif.severity === "HIGH";
            
            return (
              <div
                key={notif.id}
                onClick={() => handleOpenProject(notif.id, notif.relatedProjectId)}
                className={`group relative rounded-lg border p-3 transition-colors cursor-pointer hover:border-primary/40 ${
                  !notif.isRead 
                    ? "bg-muted/30 border-primary/20" 
                    : "bg-background border-border opacity-75"
                }`}
              >
                {!notif.isRead && (
                  <div className="absolute left-0 top-3 h-2 w-2 -translate-x-1/2 rounded-full bg-primary" />
                )}
                
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 rounded-full p-1.5 ${
                    isCritical ? "bg-destructive/10 text-destructive" :
                    isHigh ? "bg-warning/10 text-warning" :
                    "bg-info/10 text-info"
                  }`}>
                    {isCritical || isHigh ? <AlertCircle className="h-4 w-4" /> : <Info className="h-4 w-4" />}
                  </div>
                  
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-medium leading-tight text-foreground">
                        {notif.message}
                      </p>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                        {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    
                    <div className="space-y-0.5 mt-2">
                      {notif.context.map((ctx, i) => (
                        <p key={i} className="text-[11.5px] text-muted-foreground flex items-center gap-1.5">
                          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                          {ctx}
                        </p>
                      ))}
                    </div>
                    
                    <div className="mt-3 flex gap-2">
                      {notif.relatedProjectId && (
                        <Button
                          variant="default"
                          size="sm"
                          className="h-7 text-[11px] px-3 gap-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProject(notif.id, notif.relatedProjectId);
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open Project in Awarding
                        </Button>
                      )}
                      {!notif.isRead && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px] px-3"
                          onClick={(e) => {
                            e.stopPropagation();
                            markAsRead(notif.id);
                          }}
                        >
                          Mark Read
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
