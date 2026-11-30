import mongoose from 'mongoose';

const venueSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Venue name is required'],
      unique: true,
      trim: true
    },
    block: {
      type: String,
      required: [true, 'Campus block is required'],
      trim: true
    },
    capacity: {
      type: Number,
      required: [true, 'Capacity is required'],
      min: [10, 'Capacity must be at least 10']
    },
    amenities: {
      type: [String],
      default: []
    },
    isAvailable: {
      type: Boolean,
      default: true
    },
    bookingVersion: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

export const Venue = mongoose.model('Venue', venueSchema);
