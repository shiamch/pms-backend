import app from './app'
import { Config } from './config'
import { AppDataSource } from './config/data-source'
import logger from './config/logger'

/** Connects to the database, then starts the HTTP server. */
const startServer = async () => {
    try {
        await AppDataSource.initialize()
        logger.info('Database connection established successfully.')
        app.listen(Config.PORT, () => {
            logger.info(`Server is running on port: ${Config.PORT}`)
        })
    } catch (error) {
        logger.error('Error starting the server:', error)
        process.exit(1)
    }
}

void startServer()
