import { useState, useRef, useEffect } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { NotificationCenter } from "./notification-center";

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const { unreadCount, pendingOverridesCount, pendingPriceRequestsCount, pendingDeviationsCount } = useNotifications();
  const totalBadgeCount =
    unreadCount + pendingOverridesCount + pendingPriceRequestsCount + pendingDeviationsCount;
  const containerRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <Button 
        variant="ghost" 
        size="icon" 
        className="h-9 w-9 relative text-muted-foreground hover:text-foreground"
        onClick={() => setIsOpen(!isOpen)}
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
        {totalBadgeCount > 0 && (
          <span className="absolute top-1.5 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground ring-2 ring-background">
            {totalBadgeCount > 9 ? "9+" : totalBadgeCount}
          </span>
        )}
      </Button>

      <NotificationCenter isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </div>
  );
}
