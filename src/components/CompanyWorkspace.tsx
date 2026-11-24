import { createContext, useContext, useState } from 'react';
import { Building2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CompanyId, COMPANIES } from '@/lib/companyCatalog';
import { AbvImportantNotice } from '@/components/AbvImportantNotice';
import { AlumenWelcomeLetter, ALUMEN_LETTER_ID, downloadAlumenLetter } from '@/components/AlumenWelcomeLetter';

const CompanyContext = createContext<CompanyId>('abv');
export const useCompany = () => useContext(CompanyContext);

export function CompanyWorkspace({ children, licensedCompanyName }: { children: React.ReactNode; licensedCompanyName: string }) {
  const [company, setCompany] = useState<CompanyId | null>(null);
  const selectCompany = (value: CompanyId) => {
    localStorage.setItem('fastcut_active_company', value);
    if (value === 'alumen' && localStorage.getItem(ALUMEN_LETTER_ID) !== 'acknowledged') downloadAlumenLetter();
    setCompany(value);
  };
  if (!company) return (
    <div className="min-h-screen bg-background px-4 py-12 flex items-center justify-center">
      <section className="w-full max-w-lg space-y-6">
        <Building2 className="h-10 w-10 text-primary" />
        <h1 className="text-2xl font-semibold text-foreground">Select company</h1>
        <div className="space-y-3">
          {COMPANIES.map(entry => (
            <Button key={entry.id} variant="outline" onClick={() => selectCompany(entry.id)} className="w-full h-auto min-h-16 justify-between gap-4 py-4 text-left whitespace-normal">
              <span>{entry.name}</span><ArrowRight className="h-5 w-5 shrink-0" />
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
  return (
    <CompanyContext.Provider value={company}>
      <div className="bg-background border-b px-4 py-3">
        <div className="mx-auto max-w-7xl flex items-center gap-3">
          <Building2 className="h-5 w-5 shrink-0 text-primary" />
          <Select value={company} onValueChange={value => { if (value === 'abv' || value === 'alumen') selectCompany(value); }}>
            <SelectTrigger aria-label="Company" className="w-full max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{COMPANIES.map(entry => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {company === 'abv' && <AbvImportantNotice companyName={licensedCompanyName} />}
      {company === 'alumen' && <AlumenWelcomeLetter />}
      <div key={company}>{children}</div>
    </CompanyContext.Provider>
  );
}