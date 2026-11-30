import {notFound} from 'next/navigation';

// Every other URL of the cleaning host is rewritten here by the proxy: the localized not-found page.
export default function CleaningCatchAll() {
  notFound();
}
