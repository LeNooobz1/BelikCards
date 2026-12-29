import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const rooms=sqliteTable('rooms',{code:text('code').primaryKey(),state:text('state').notNull(),rev:integer('rev').notNull(),updated:integer('updated').notNull()})

export const players=sqliteTable('players',{
 id:text('id').primaryKey(),username:text('username').notNull(),canonical:text('canonical').notNull().unique(),
 salt:text('salt').notNull(),verifier:text('verifier').notNull()
})
export const sessions=sqliteTable('sessions',{
 digest:text('digest').primaryKey(),player:text('player').notNull().references(()=>players.id,{onDelete:'cascade'}),
 expires:integer('expires').notNull()
})
export const loginLimits=sqliteTable('login_limits',{
 bucket:text('bucket').primaryKey(),attempts:integer('attempts').notNull(),expires:integer('expires').notNull()
})
