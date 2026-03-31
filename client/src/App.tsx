import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AlertsDropdown } from "@/components/AlertsDropdown";
import Dashboard from "@/pages/Dashboard";
import SongCatalog from "@/pages/SongCatalog";
import SongDetail from "@/pages/SongDetail";
import Conflicts from "@/pages/Conflicts";
import Integrations from "@/pages/Integrations";
import Territories from "@/pages/Territories";
import Settings from "@/pages/Settings";
import Search from "@/pages/Search";
import Audit from "@/pages/Audit";
import MLCSearch from "@/pages/MLCSearch";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/catalog" component={SongCatalog} />
      <Route path="/song/:id" component={SongDetail} />
      <Route path="/search" component={Search} />
      <Route path="/conflicts" component={Conflicts} />
      <Route path="/integrations" component={Integrations} />
      <Route path="/territories" component={Territories} />
      <Route path="/settings" component={Settings} />
      <Route path="/audit" component={Audit} />
      <Route path="/mlc-search" component={MLCSearch} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SidebarProvider style={style as React.CSSProperties}>
          <div className="flex h-screen w-full">
            <AppSidebar />
            <div className="flex flex-col flex-1">
              <header className="flex items-center justify-between p-4 border-b">
                <SidebarTrigger data-testid="button-sidebar-toggle" />
                <div className="flex items-center gap-2">
                  <AlertsDropdown />
                  <ThemeToggle />
                </div>
              </header>
              <main className="flex-1 overflow-auto p-6">
                <Router />
              </main>
            </div>
          </div>
        </SidebarProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
