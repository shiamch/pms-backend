import winston from 'winston'
import { Config } from '.'

const isTest = Config.NODE_ENV === 'test'

const logger = winston.createLogger({
    level: 'info',
    defaultMeta: { service: 'pms-backend' },
    transports: [
        new winston.transports.File({
            level: 'debug',
            dirname: 'logs',
            filename: 'debug.log',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.json(),
            ),
            silent: isTest,
        }),
        new winston.transports.Console({
            level: 'info',
            format: winston.format.combine(
                winston.format.timestamp(),
                winston.format.json(),
                winston.format.prettyPrint(),
            ),
            silent: isTest,
        }),
    ],
})

export default logger
