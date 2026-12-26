import { EntityManager } from 'typeorm'
import { Course } from './course.entity'

/**
 * Locks the course row until the transaction ends, so changes to one course
 * run one at a time. Null if the course does not exist or is in the trash.
 */
export const lockCourse = (manager: EntityManager, courseId: number) =>
    manager.getRepository(Course).findOne({
        where: { id: courseId },
        lock: { mode: 'pessimistic_write' },
    })
