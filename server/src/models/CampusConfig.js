import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { STUDENT_DEPARTMENTS, ACADEMIC_YEARS, SECTIONS, EVENT_CATEGORIES } from '../config/constants.js';

const campusConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'DEFAULT',
      unique: true
    },
    campusName: {
      type: String,
      required: true,
      trim: true
    },
    campusTagline: {
      type: String,
      default: 'Centralized Campus Event Management Portal',
      trim: true
    },
    locationLabel: {
      type: String,
      default: '',
      trim: true
    },
    allowedEmailDomains: {
      type: [String],
      default: () => [...config.campus.allowedEmailDomains]
    },
    departments: {
      type: [String],
      default: () => [...STUDENT_DEPARTMENTS]
    },
    courses: {
      type: [String],
      default: () => ['B.Tech', 'M.Tech', 'MCA', 'MBA', 'B.Pharm']
    },
    academicStructure: {
      type: [
        {
          _id: false,
          course: { type: String, required: true, trim: true },
          departments: { type: [String], default: [] },
          academicYears: { type: [Number], default: [1, 2, 3, 4] },
          sections: { type: [String], default: ['A', 'B', 'C', 'D'] }
        }
      ],
      default: () => []
    },
    academicYears: {
      type: [Number],
      default: () => [...ACADEMIC_YEARS]
    },
    sections: {
      type: [String],
      default: () => [...SECTIONS]
    },
    eventCategories: {
      type: [String],
      default: () => [...EVENT_CATEGORIES]
    },
    eligibilityRules: {
      type: String,
      default: 'Open to all verified enrolled students',
      trim: true
    },
    ticketPrefix: {
      type: String,
      default: config.campus.ticketPrefix || 'EVN',
      uppercase: true,
      trim: true
    },
    checkInSettings: {
      openMinutesBefore: {
        type: Number,
        default: 60,
        min: 0,
        max: 1440
      },
      closeMinutesAfter: {
        type: Number,
        default: 120,
        min: 0,
        max: 1440
      }
    },
    contactInfo: {
      officeName: { type: String, default: 'Office of Student Welfare' },
      officeLocation: { type: String, default: '' },
      supportEmail: { type: String, default: '' },
      helpline: { type: String, default: '' }
    },
    branding: {
      collegeLogoUrl: {
        type: String,
        trim: true,
        default: ''
      },
      collegeLogoPublicId: {
        type: String,
        trim: true,
        default: ''
      },
      disclaimer: {
        type: String,
        default: 'Institutional events and academic schedules are managed by campus administration.'
      }
    }
  },
  {
    timestamps: true
  }
);

export const CampusConfig = mongoose.model('CampusConfig', campusConfigSchema);

export const getOrCreateCampusConfig = async () => {
  let doc = await CampusConfig.findOne({ key: 'DEFAULT' });
  if (!doc) {
    doc = await CampusConfig.create({
      key: 'DEFAULT',
      campusName: config.campus.name,
      allowedEmailDomains: config.campus.allowedEmailDomains,
      departments: [...STUDENT_DEPARTMENTS],
      academicYears: [...ACADEMIC_YEARS],
      sections: [...SECTIONS],
      eventCategories: [...EVENT_CATEGORIES],
      ticketPrefix: config.campus.ticketPrefix || 'EVN',
      checkInSettings: {
        openMinutesBefore: 60,
        closeMinutesAfter: 120
      }
    });
  } else if (!doc.checkInSettings || doc.checkInSettings.openMinutesBefore === undefined) {
    doc.checkInSettings = {
      openMinutesBefore: 60,
      closeMinutesAfter: 120
    };
    await doc.save();
  }
  return doc;
};
