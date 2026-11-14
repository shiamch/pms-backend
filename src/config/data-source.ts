import 'reflect-metadata'
import path from 'path'
import { DataSource } from 'typeorm'
import { Config } from '.'
import { User } from '../modules/users/user.entity'
import { RefreshToken } from '../modules/auth/refresh-token.entity'
import { Blog } from '../modules/blogs/blog.entity'

export const AppDataSource = new DataSource({
    type: 'postgres',
    host: Config.DB_HOST,
    port: Config.DB_PORT,
    username: Config.DB_USERNAME,
    password: Config.DB_PASSWORD,
    database: Config.DB_NAME,
    // Never use synchronize outside tests, it can drop production data.
    synchronize: false,
    logging: false,
    entities: [User, RefreshToken, Blog],
    migrations: [path.join(__dirname, '../migration/*.{ts,js}')],
    subscribers: [],
})
