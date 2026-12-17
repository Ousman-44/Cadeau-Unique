export async function pgStore(url){
  const {Pool}=await import('pg');
  const pool=new Pool({connectionString:url,max:5,connectionTimeoutMillis:10000});
  pool.on('error',error=>console.error('Connexion base:',error.code||error.name));
  await pool.query(`CREATE TABLE IF NOT EXISTS gifts (
    id BIGSERIAL PRIMARY KEY,
    recipient VARCHAR(80) NOT NULL,
    gift VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query('CREATE INDEX IF NOT EXISTS gifts_recipient_idx ON gifts(recipient)');
  await pool.query(`CREATE TABLE IF NOT EXISTS daily_ai_usage (
    day DATE PRIMARY KEY,
    calls INTEGER NOT NULL CHECK (calls >= 0)
  )`);
  const queryGifts=async(db,id)=>(await db.query('SELECT gift FROM gifts WHERE recipient = $1 ORDER BY id',[id])).rows.map(r=>r.gift);
  return {
    read: id=>queryGifts(pool,id),
    reserveQuota:async(limit)=>{
      const r=await pool.query(`INSERT INTO daily_ai_usage(day,calls)
        VALUES ((NOW() AT TIME ZONE 'UTC')::date,1)
        ON CONFLICT(day) DO UPDATE SET calls=daily_ai_usage.calls+1
        WHERE daily_ai_usage.calls < $1
        RETURNING calls`,[limit]);
      return r.rowCount===1;
    },
    add:async ({recipient,gift,confirmSimilar},classify)=>{
      const client=await pool.connect();
      try{
        await client.query('BEGIN');
        // Les inscriptions d'un même destinataire sont sérialisées. L'IA lit la liste à jour.
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[recipient]);
        const existing=await queryGifts(client,recipient);
        let result=await classify(gift,existing);
        if(result.status==='available'||(result.status==='similar'&&confirmSimilar)){
          if(existing.length>=100){await client.query('ROLLBACK');return {status:'capacity'}}
          await client.query('INSERT INTO gifts(recipient,gift) VALUES ($1,$2)',[recipient,gift]);
          result={status:'saved'};
        }
        await client.query('COMMIT');return result;
      }catch(error){await client.query('ROLLBACK');throw error}finally{client.release()}
    },
    close:()=>pool.end()
  }
}
