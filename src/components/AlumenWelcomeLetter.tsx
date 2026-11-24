import { useState } from "react";
import { Download, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription } from "@/components/ui/alert-dialog";
import letter from "@/assets/alumen-welcome-letter.pdf.asset.json";

export const ALUMEN_LETTER_ID = "alumen-welcome-letter-2026-11";

export function downloadAlumenLetter() {
  const a = document.createElement("a");
  a.href = letter.url;
  a.download = "Alumen-Welcome-Letter.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function AlumenWelcomeLetter() {
  const [done, setDone] = useState(() => {
    try { return localStorage.getItem(ALUMEN_LETTER_ID) === "acknowledged"; } catch { return false; }
  });
  const [downloaded, setDownloaded] = useState(false);
  const finish = () => {
    try { localStorage.setItem(ALUMEN_LETTER_ID, "acknowledged"); } catch { /* this visit only */ }
    setDone(true);
  };
  return (
    <AlertDialog open={!done}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-primary" />Message from the Developer</AlertDialogTitle>
          <AlertDialogDescription>Welcome to the FastCut trial. Your welcome letter from Takudzwa Singo (Envoy Harry) is downloading. Please save it and read the steps.</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button onClick={() => { downloadAlumenLetter(); setDownloaded(true); }}><Download className="mr-2 h-4 w-4" />Download letter</Button>
          <Button variant="outline" onClick={finish} disabled={!downloaded}>I have saved the letter — continue</Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
