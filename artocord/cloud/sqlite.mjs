/* SPDX-License-Identifier: GPL-3.0-or-later */
export class DurableSqlite {
 constructor(storage){this.storage=storage;}
 exec(sql){for(const statement of sql.split(';').map(x=>x.trim()).filter(Boolean)){if(/^PRAGMA (?:journal_mode|busy_timeout)\b/i.test(statement))continue;this.storage.sql.exec(statement);}}
 prepare(sql){const execute=(args)=>this.storage.sql.exec(sql,...args);return{get:(...args)=>execute(args).toArray()[0],all:(...args)=>execute(args).toArray(),run:(...args)=>{const cursor=execute(args);return{changes:cursor.rowsWritten};}};}
 transactionSync(work){return this.storage.transactionSync(work);}
 close(){}
}
