import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';

/**
 * Safely converts a string to MongoDB ObjectId with validation
 * @param id - String to convert to ObjectId
 * @param fieldName - Name of the field for error messages
 * @returns Valid ObjectId
 * @throws BadRequestException if the ID is invalid
 */
export function toObjectId(id: string, fieldName = 'ID'): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new BadRequestException(
      `Invalid ${fieldName} format: "${id}". Must be a valid MongoDB ObjectId.`
    );
  }
  return new Types.ObjectId(id);
}

/**
 * Safely converts an array of strings to MongoDB ObjectIds with validation
 * @param ids - Array of strings to convert to ObjectIds
 * @param fieldName - Name of the field for error messages
 * @returns Array of valid ObjectIds
 * @throws BadRequestException if any ID is invalid
 */
export function toObjectIds(ids: string[], fieldName = 'IDs'): Types.ObjectId[] {
  return ids.map((id, index) => {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(
        `Invalid ${fieldName}[${index}] format: "${id}". Must be a valid MongoDB ObjectId.`
      );
    }
    return new Types.ObjectId(id);
  });
}

/**
 * Checks if a string is a valid MongoDB ObjectId
 * @param id - String to validate
 * @returns True if valid ObjectId, false otherwise
 */
export function isValidObjectId(id: string): boolean {
  return Types.ObjectId.isValid(id);
}

/**
 * Safely converts a string to ObjectId, returns null if invalid
 * @param id - String to convert
 * @returns ObjectId or null if invalid
 */
export function toObjectIdOrNull(id: string): Types.ObjectId | null {
  return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
}
