import 'dotenv/config';
import { seedSupabaseCatalog } from '../server/supabaseCatalogStorage';

try {
  const count = await seedSupabaseCatalog();
  console.log(`Imported catalog and ${count} images into Supabase.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Catalog import failed.');
  process.exitCode = 1;
}
