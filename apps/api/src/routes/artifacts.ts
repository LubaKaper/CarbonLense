import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { getSignedDownloadUrl } from '../lib/storage';

const router = Router();

// GET /artifacts/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { type } = req.query; // 'pdf' | 'json' | 'zip'

    const { data: artifact } = await supabase
      .from('report_artifacts')
      .select('*')
      .eq('id', id)
      .single();
    if (!artifact) {
      return res.status(404).json({ error: 'Artifact not found', code: 'NOT_FOUND' });
    }

    let key: string | null = null;
    if (type === 'pdf') key = artifact.pdf_key;
    else if (type === 'json') key = artifact.json_key;
    else if (type === 'zip') key = artifact.zip_key;
    else key = artifact.pdf_key; // default to PDF

    if (!key) {
      return res.status(404).json({ error: 'Artifact file not found', code: 'NOT_FOUND' });
    }

    const signedUrl = await getSignedDownloadUrl(key, 900); // 15 min

    return res.json({ signed_url: signedUrl });
  } catch (err: any) {
    console.error('GET /artifacts/:id error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
